<?php

namespace App\Platform\Admin;

use App\Exceptions\BusinessException;
use App\Platform\Models\Admin;
use App\Platform\Models\AdminToken;
use App\Platform\Models\AuditLog;
use App\Platform\Support\PlatformMail;
use App\Platform\Support\PlatformSms;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

/**
 * Signing in to the PatoPro Console:
 *   1. email + password → a 6-digit code goes by SMS and email, the page gets a ticket
 *   2. ticket + code → a token (kept by the website in an httpOnly cookie)
 * With two_step off (PLATFORM_CONSOLE_TWO_STEP=false) step 1 gives the token directly.
 */
class ConsoleAuth
{
    private const MAX_CODE_ATTEMPTS = 5;

    public function __construct(
        private readonly PlatformSms $sms,
        private readonly PlatformMail $mail,
    ) {}

    /**
     * @return array{two_step: bool, ticket?: string, sent_via?: array<int, string>, debug_code?: string, token?: string, expires_at?: string, admin?: array}
     */
    public function attempt(string $email, string $password, string $ip, ?string $agent): array
    {
        $email = mb_strtolower(trim($email));
        $key = 'console-login:'.$ip.'|'.$email;
        if (RateLimiter::tooManyAttempts($key, 5)) {
            throw new BusinessException(__('Too many attempts. Wait :minutes minutes and try again.', ['minutes' => (int) ceil(RateLimiter::availableIn($key) / 60)]), 'TOO_MANY_ATTEMPTS', 429);
        }

        $admin = Admin::query()->where('email', $email)->first();
        if (! $admin || ! $admin->is_active || ! Hash::check($password, $admin->password)) {
            RateLimiter::hit($key, 15 * 60);
            AuditLog::record($admin, 'login.failed', null, ['email' => $email]);

            throw new BusinessException(__('Wrong email or password.'), 'INVALID_LOGIN', 422);
        }
        RateLimiter::clear($key);

        if (! config('patopro.platform.console.two_step')) {
            return ['two_step' => false] + $this->issue($admin, $ip, $agent);
        }

        $ticket = Str::random(48);
        $code = (string) random_int(100000, 999999);
        $minutes = (int) config('patopro.platform.console.code_minutes', 10);
        $admin->forceFill([
            'login_challenge' => hash('sha256', $ticket),
            'login_code_hash' => Hash::make($code),
            'login_code_expires_at' => now()->addMinutes($minutes),
            'login_attempts' => 0,
        ])->save();

        $text = __('PatoPro Console sign-in code: :code. It expires in :minutes minutes. If this was not you, change your password.', ['code' => $code, 'minutes' => $minutes]);
        $via = [];
        if ($admin->phone && $this->sms->send($admin->phone, $text)) {
            $via[] = 'sms';
        }
        if ($this->mail->send($admin->email, __('PatoPro Console sign-in code: :code', ['code' => $code]), $text."\n\nSHEZONI PatoPro")) {
            $via[] = 'email';
        }

        $result = ['two_step' => true, 'ticket' => $ticket, 'sent_via' => $via];
        if (! app()->isProduction() && ! $via) {
            $result['debug_code'] = $code; // a PC without SMS or email
        } elseif (! $via) {
            throw new BusinessException(__('The sign-in code could not be sent by SMS or email. Check the SMS and mail settings in .env, or sign in with PLATFORM_CONSOLE_TWO_STEP=false for now.'), 'CODE_NOT_SENT', 503);
        }

        return $result;
    }

    /** @return array{token: string, expires_at: string, admin: array} */
    public function verify(string $ticket, string $code, string $ip, ?string $agent): array
    {
        $admin = Admin::query()->where('login_challenge', hash('sha256', $ticket))->first();
        if (! $admin || ! $admin->is_active) {
            throw new BusinessException(__('This sign-in has ended. Sign in again.'), 'TICKET_INVALID', 422);
        }
        if (! $admin->login_code_expires_at || $admin->login_code_expires_at->isPast()) {
            $this->clearCode($admin);

            throw new BusinessException(__('The code has expired. Sign in again to get a new one.'), 'CODE_EXPIRED', 422);
        }
        if (! Hash::check(trim($code), (string) $admin->login_code_hash)) {
            $admin->increment('login_attempts');
            if ($admin->login_attempts >= self::MAX_CODE_ATTEMPTS) {
                $this->clearCode($admin);
                AuditLog::record($admin, 'login.code_failed');

                throw new BusinessException(__('Too many wrong codes. Sign in again.'), 'TOO_MANY_ATTEMPTS', 422);
            }

            throw new BusinessException(__('Wrong code. Check the SMS or email and try again.'), 'WRONG_CODE', 422);
        }

        $this->clearCode($admin);

        return $this->issue($admin, $ip, $agent);
    }

    public function logout(AdminToken $token): void
    {
        $token->delete();
    }

    private function clearCode(Admin $admin): void
    {
        $admin->forceFill(['login_challenge' => null, 'login_code_hash' => null, 'login_code_expires_at' => null, 'login_attempts' => 0])->save();
    }

    /** @return array{token: string, expires_at: string, admin: array} */
    private function issue(Admin $admin, string $ip, ?string $agent): array
    {
        $plain = Str::random(64);
        $expires = now()->addHours(max(1, (int) config('patopro.platform.console.session_hours', 12)));
        $admin->tokens()->create([
            'token_hash' => AdminToken::hash($plain),
            'ip' => $ip,
            'user_agent' => $agent ? mb_substr($agent, 0, 255) : null,
            'last_used_at' => now(),
            'expires_at' => $expires,
        ]);
        $admin->tokens()->where('expires_at', '<', now())->delete();
        $admin->forceFill(['last_login_at' => now(), 'last_login_ip' => $ip])->save();
        AuditLog::record($admin, 'login');

        return ['token' => $plain, 'expires_at' => $expires->toIso8601String(), 'admin' => $admin->toConsoleArray()];
    }
}
