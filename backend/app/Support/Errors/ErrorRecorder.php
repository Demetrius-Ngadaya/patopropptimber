<?php

namespace App\Support\Errors;

use App\Exceptions\BusinessException;
use App\Models\Core\ErrorReport;
use App\Models\Core\User;
use App\Platform\Admin\EnterBusiness;
use App\Platform\Support\BusinessManager;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

/**
 * Writes down every error a person meets, for the Software Engineer:
 * who (user, role), where (business, screen, address), when, and what they
 * were doing (the action, the last button they pressed, the form data without
 * passwords). Never throws: a broken error log must not break the app.
 */
final class ErrorRecorder
{
    /** The same person meeting the same error again within this many minutes adds to one entry. */
    private const MERGE_MINUTES = 10;

    private const HIDDEN = '/pass|token|secret|^pin$|_pin$|otp|^code$|cvv|card_number|authorization|api_key|private_key/i';

    private static bool $busy = false;

    /** A crash on the server (the report pipeline: errors nobody expected). */
    public static function crash(Throwable $e): void
    {
        $status = method_exists($e, 'getStatusCode') ? (int) $e->getStatusCode() : 500;
        self::server($e, 'error', $status);
    }

    /**
     * A refusal the person was shown (no permission, not found, a business rule…).
     * Recorded for signed-in people only, so robots probing addresses add nothing.
     */
    public static function refusal(Throwable $e, int $status, Request $request): void
    {
        if (in_array($status, [401, 422], true) && ! $e instanceof BusinessException) {
            return; // signed out, or a form to correct: not a fault
        }
        if ($request->is('api/v1/errors/report') || ($status < 500 && ! self::user($request))) {
            return;
        }
        self::server($e, $status >= 500 ? 'error' : 'warning', $status);
    }

    /** What the website or the phone app reported (a screen crashed, the server could not be reached…). */
    public static function client(array $data, Request $request): void
    {
        $source = $request->header('X-Requested-With') === 'PatoProMobile' || ($data['platform'] ?? '') === 'mobile' ? 'mobile' : 'web';
        $context = array_filter([
            'kind' => $data['kind'] ?? 'crash',
            'request' => isset($data['path']) ? array_filter(['method' => $data['method'] ?? null, 'path' => $data['path'], 'status' => $data['status'] ?? null]) : null,
            'breadcrumbs' => $data['breadcrumbs'] ?? null,
            'device' => $data['device'] ?? null,
            'url' => $data['url'] ?? null,
        ]);

        self::save([
            'source' => $source,
            'level' => 'error',
            'status' => isset($data['status']) ? (int) $data['status'] : null,
            'code' => null,
            'exception' => Str::limit((string) ($data['name'] ?? 'Error'), 185, ''),
            'message' => Str::limit((string) $data['message'], 2000),
            'file' => null,
            'line' => null,
            'trace' => isset($data['stack']) ? Str::limit((string) $data['stack'], 12000) : null,
            'method' => $data['method'] ?? null,
            'path' => isset($data['path']) ? Str::limit((string) $data['path'], 250, '') : null,
            'route' => null,
            'page' => isset($data['page']) ? Str::limit((string) $data['page'], 250, '') : null,
            'action' => isset($data['action']) ? Str::limit((string) $data['action'], 250, '') : self::lastClick($data['breadcrumbs'] ?? []),
            'app_version' => $data['app_version'] ?? null,
            'context' => $context ?: null,
            'fingerprint' => sha1(implode('|', [$source, $data['name'] ?? '', self::normalise((string) $data['message']), $data['kind'] ?? '', $data['page'] ?? ''])),
        ] + self::who($request, true));
    }

    // ------------------------------------------------------------------ inside

    private static function server(Throwable $e, string $level, int $status): void
    {
        $console = app()->runningInConsole() && ! app()->runningUnitTests();
        $request = $console ? null : request();
        $file = self::relative($e->getFile());
        $code = $e instanceof BusinessException ? $e->errorCode : null;
        $route = $request?->route()?->getName();

        $context = $request ? array_filter([
            'input' => self::clean($request->except(['_method'])) ?: null,
            'query' => self::clean($request->query()) ?: null,
            'branch_id' => $request->header('X-Branch-Id'),
            'previous' => $e->getPrevious() ? class_basename($e->getPrevious()).': '.Str::limit($e->getPrevious()->getMessage(), 500) : null,
        ]) : array_filter(['command' => self::command()]);

        self::save([
            'source' => $console ? 'background' : 'server',
            'level' => $level,
            'status' => $console ? null : $status,
            'code' => $code,
            'exception' => get_class($e),
            'message' => Str::limit($e->getMessage() !== '' ? $e->getMessage() : class_basename($e), 2000),
            'file' => $level === 'error' ? Str::limit($file, 250, '') : null,
            'line' => $level === 'error' ? $e->getLine() : null,
            'trace' => $level === 'error' ? Str::limit($e->getTraceAsString(), 12000) : null,
            'method' => $request?->method(),
            'path' => $request ? Str::limit('/'.ltrim($request->path(), '/'), 250, '') : null,
            'route' => $route,
            'page' => $request ? self::header($request, 'X-Page') : null,
            'action' => $console ? Str::limit('Running '.self::command(), 250, '') : self::action($request, $route),
            'app_version' => $request ? self::header($request, 'X-App-Version', 40) : null,
            'context' => $context ?: null,
            // Crashes: the same place in the code. Refusals: the same refusal on the same action.
            'fingerprint' => sha1($level === 'error'
                ? implode('|', ['server', get_class($e), $file, $e->getLine(), self::normalise($e->getMessage())])
                : implode('|', ['refusal', $status, $code, $route ?? $request?->path(), self::normalise($e->getMessage())])),
        ] + ($request ? self::who($request) : self::nobody()));
    }

    private static function save(array $row): void
    {
        if (self::$busy) {
            return;
        }
        self::$busy = true;
        try {
            $row += self::business();
            $now = now();
            $recent = ErrorReport::query()
                ->where('fingerprint', $row['fingerprint'])
                ->where('business_id', $row['business_id'])
                ->where('user_id', $row['user_id'])
                ->whereNull('resolved_at')
                ->where('occurred_at', '>=', $now->copy()->subMinutes(self::MERGE_MINUTES))
                ->latest('id')->first();

            if ($recent) {
                $recent->forceFill(['repeats' => $recent->repeats + 1, 'last_seen_at' => $now])->save();

                return;
            }
            ErrorReport::query()->create($row + ['occurred_at' => $now, 'last_seen_at' => $now, 'repeats' => 1]);
        } catch (Throwable $failure) {
            // The error log itself failed (database down, table not made yet): the normal log still has it.
            Log::warning('Could not record an error for the Software Engineer: '.$failure->getMessage());
        } finally {
            self::$busy = false;
        }
    }

    /** @return array<string, mixed> */
    private static function who(Request $request, bool $check = false): array
    {
        $user = self::user($request, $check);
        if (! $user) {
            return self::nobody() + ['ip' => $request->ip(), 'user_agent' => Str::limit((string) $request->userAgent(), 250, '')];
        }
        $token = method_exists($user, 'currentAccessToken') ? $user->currentAccessToken() : null;
        $console = $token && is_string($token->name ?? null) && str_starts_with($token->name, EnterBusiness::PREFIX);

        return [
            'user_id' => $user->id,
            'user_name' => Str::limit((string) $user->name, 115, ''),
            'username' => Str::limit((string) ($user->username ?? $user->phone ?? $user->email), 75, ''),
            'user_role' => $user->isStaff() ? Str::limit((string) ($user->role?->name ?? ''), 75, '') : null,
            'user_type' => $console ? 'console' : $user->type,
            'ip' => $request->ip(),
            'user_agent' => Str::limit((string) $request->userAgent(), 250, ''),
        ];
    }

    private static function nobody(): array
    {
        return ['user_id' => null, 'user_name' => null, 'username' => null, 'user_role' => null, 'user_type' => 'guest', 'ip' => null, 'user_agent' => null];
    }

    /**
     * The signed-in person. Refusals and crashes only use a sign-in the request already
     * checked: the error log must never sign anyone in by itself (that could leave a
     * sign-in behind for the next request in the same process). Reports from the screen
     * (errors/report) check the sign-in like any other request.
     */
    private static function user(Request $request, bool $check = false): ?User
    {
        try {
            $guard = auth()->guard('sanctum');
            $user = $guard->hasUser() ? $guard->user() : ($check ? $request->user('sanctum') : null);

            return $user instanceof User ? $user : null;
        } catch (Throwable) {
            return null;
        }
    }

    private static function business(): array
    {
        try {
            $current = business();
            if ($current->onPlatform()) {
                return ['business_id' => $current->id(), 'business_name' => Str::limit($current->name(), 155, '')];
            }
            if (BusinessManager::platformMode()) {
                return ['business_id' => null, 'business_name' => null]; // the platform's own pages
            }

            return ['business_id' => null, 'business_name' => Str::limit($current->name(), 155, '') ?: null];
        } catch (Throwable) {
            return ['business_id' => null, 'business_name' => null];
        }
    }

    /** "Clicked “Save sale” · Adding sales" — what the person was doing, in words. */
    private static function action(Request $request, ?string $route): ?string
    {
        $described = self::describe($route, $request->method());
        $click = self::header($request, 'X-Action', 120);

        $text = $click ? 'Clicked “'.$click.'”'.($described ? ' · '.$described : '') : $described;

        return $text ? Str::limit($text, 250, '') : null;
    }

    /** admin.sales.store → "Adding sales"; admin.products.index → "Opening the list of products". */
    public static function describe(?string $route, string $method = 'GET'): ?string
    {
        if (! $route) {
            return null;
        }
        $parts = explode('.', $route);
        if (in_array($parts[0], ['admin', 'shop', 'platform', 'auth'], true) && count($parts) > 1) {
            array_shift($parts);
        }
        $verb = count($parts) > 1 ? array_pop($parts) : null;
        $thing = Str::of(implode(' ', $parts))->replace(['-', '_'], ' ')->squish()->toString();

        return match ($verb) {
            'index' => 'Opening the list of '.$thing,
            'show' => 'Opening '.$thing,
            'store' => 'Adding '.$thing,
            'update' => 'Changing '.$thing,
            'destroy' => 'Deleting '.$thing,
            'restore' => 'Restoring '.$thing,
            'export' => 'Exporting '.$thing,
            null => Str::ucfirst($thing),
            default => Str::ucfirst(trim(str_replace(['-', '_'], ' ', $verb).' · '.$thing, ' ·')),
        } ?: ($method.' '.$route);
    }

    private static function lastClick(mixed $breadcrumbs): ?string
    {
        if (! is_array($breadcrumbs)) {
            return null;
        }
        foreach (array_reverse($breadcrumbs) as $crumb) {
            if (is_string($crumb) && str_starts_with($crumb, 'Clicked')) {
                return Str::limit($crumb, 250, '');
            }
        }

        return null;
    }

    /** Headers the website and the app send (URL-encoded so any language fits). */
    private static function header(Request $request, string $name, int $max = 250): ?string
    {
        $value = $request->header($name);
        if (! is_string($value) || $value === '') {
            return null;
        }

        return Str::limit(trim(rawurldecode($value)), $max, '') ?: null;
    }

    /** Form data without passwords, codes or tokens, and short. */
    private static function clean(array $data, int $depth = 0): array
    {
        $out = [];
        foreach (array_slice($data, 0, 60, true) as $key => $value) {
            if (is_string($key) && preg_match(self::HIDDEN, $key)) {
                $out[$key] = '[hidden]';
            } elseif ($value instanceof UploadedFile) {
                $out[$key] = '[file '.Str::limit($value->getClientOriginalName(), 60).']';
            } elseif (is_array($value)) {
                $out[$key] = $depth < 3 ? self::clean($value, $depth + 1) : '[…]';
            } elseif (is_string($value)) {
                $out[$key] = Str::limit($value, 300);
            } else {
                $out[$key] = $value;
            }
        }
        if (count($data) > 60) {
            $out['…'] = (count($data) - 60).' more';
        }

        return $out;
    }

    /** Numbers and ids out, so "Sale 512 not found" and "Sale 513 not found" are the same error. */
    private static function normalise(string $message): string
    {
        return Str::limit(preg_replace(['/\d+/', '/"[^"]*"|\'[^\']*\'/'], ['#', '"…"'], $message) ?? $message, 300, '');
    }

    private static function relative(string $file): string
    {
        $base = rtrim(base_path(), '/').'/';

        return str_starts_with($file, $base) ? substr($file, strlen($base)) : $file;
    }

    private static function command(): string
    {
        $argv = array_slice($_SERVER['argv'] ?? [], 1, 6);

        return 'php artisan '.Str::limit(implode(' ', $argv), 200, '');
    }
}
