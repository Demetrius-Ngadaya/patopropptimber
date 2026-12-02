<?php

namespace App\Support\Errors;

use App\Models\Core\ErrorReport;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

/**
 * The error log as the Software Engineer reads it: filters, the detail of one error
 * with how often the same error happened, and marking it solved. Used by the Console
 * (every business) and by System → Errors inside a business (that business only).
 */
final class ErrorReportList
{
    public function __construct(private readonly ?int $businessId = null, private readonly bool $allBusinesses = false) {}

    public function query(): Builder
    {
        $query = ErrorReport::query();
        if (! $this->allBusinesses) {
            $query->where('business_id', $this->businessId);
        }

        return $query;
    }

    /** ?status=open|solved|all &level= &source= &business_id= &q= &from= &to= &user_id= */
    public function filtered(Request $request): Builder
    {
        $query = $this->query();

        match ($request->query('status', 'open')) {
            'solved' => $query->whereNotNull('resolved_at'),
            'all' => null,
            default => $query->whereNull('resolved_at'),
        };
        if (in_array($level = $request->query('level'), ['error', 'warning'], true)) {
            $query->where('level', $level);
        }
        if (in_array($source = $request->query('source'), ['server', 'web', 'mobile', 'background'], true)) {
            $query->where('source', $source);
        }
        if ($this->allBusinesses && ($id = $request->integer('business_id'))) {
            $query->where('business_id', $id);
        }
        if ($id = $request->integer('user_id')) {
            $query->where('user_id', $id);
        }
        if ($from = $request->date('from')) {
            $query->where('occurred_at', '>=', $from->startOfDay());
        }
        if ($to = $request->date('to')) {
            $query->where('occurred_at', '<=', $to->endOfDay());
        }
        if ($q = trim((string) $request->query('q'))) {
            $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $q).'%';
            $query->where(fn (Builder $w) => $w->where('message', 'like', $like)->orWhere('user_name', 'like', $like)->orWhere('username', 'like', $like)
                ->orWhere('page', 'like', $like)->orWhere('path', 'like', $like)->orWhere('code', 'like', $like)->orWhere('exception', 'like', $like)
                ->orWhere('business_name', 'like', $like)->orWhere('action', 'like', $like));
        }

        return $query->latest('occurred_at')->latest('id');
    }

    /** Counts for the tabs and the header. */
    public function summary(): array
    {
        $open = fn () => $this->query()->whereNull('resolved_at');

        return [
            'open' => $open()->count(),
            'open_errors' => $open()->where('level', 'error')->count(),
            'today' => $this->query()->where('occurred_at', '>=', now()->startOfDay())->count(),
            'last_7_days' => $this->query()->where('occurred_at', '>=', now()->subDays(7))->count(),
        ];
    }

    public function find(int $id): ErrorReport
    {
        return $this->query()->whereKey($id)->firstOrFail();
    }

    /** One error, with the other times the same error happened (everyone, this business or all). */
    public function detail(ErrorReport $report): array
    {
        $same = $this->query()->where('fingerprint', $report->fingerprint);

        return $report->toDetailArray() + [
            'same' => [
                'times' => (int) (clone $same)->sum('repeats'),
                'people' => (clone $same)->whereNotNull('user_id')->distinct()->count('user_id'),
                'businesses' => $this->allBusinesses ? (clone $same)->whereNotNull('business_id')->distinct()->count('business_id') : null,
                'first_at' => (clone $same)->min('occurred_at'),
                'recent' => (clone $same)->whereKeyNot($report->id)->latest('occurred_at')->limit(10)->get()->map->toListArray()->all(),
            ],
        ];
    }

    /** Marks this error, and every open copy of the same error, solved. Returns how many. */
    public function resolve(ErrorReport $report, string $by, ?string $note): int
    {
        return $this->query()->where('fingerprint', $report->fingerprint)->whereNull('resolved_at')
            ->update(['resolved_at' => now(), 'resolved_by' => mb_substr($by, 0, 120), 'resolution_note' => $note !== null && $note !== '' ? mb_substr($note, 0, 500) : null, 'updated_at' => now()]);
    }

    public function reopen(ErrorReport $report): void
    {
        $report->forceFill(['resolved_at' => null, 'resolved_by' => null, 'resolution_note' => null])->save();
    }
}
