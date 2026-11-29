<?php

namespace App\Platform\Http\Controllers\Console;

use App\Platform\Admin\Present;
use App\Platform\Models\Business;
use App\Platform\Models\Payment;
use Illuminate\Http\JsonResponse;

/** The Console's first page: how the platform is doing. */
class DashboardController extends ConsoleController
{
    /** GET platform/console/dashboard */
    public function index(): JsonResponse
    {
        $businesses = Business::query()->with('plan')->get();

        $byState = array_fill_keys(['trial', 'active', 'grace', 'read_only', 'suspended', 'archived'], 0);
        $monthly = 0.0;
        $byPlan = [];
        foreach ($businesses as $b) {
            $state = $b->state()->value;
            $byState[$state] = ($byState[$state] ?? 0) + 1;
            if ($b->plan) {
                $byPlan[$b->plan->name] = ($byPlan[$b->plan->name] ?? 0) + 1;
            }
            if ($state === 'active' && $b->plan) {
                $monthly += $b->billing_cycle === 'yearly' ? (float) $b->plan->price_yearly / 12 : (float) $b->plan->price_monthly;
            }
        }

        $paid = fn ($from, $to) => (float) Payment::query()->where('status', 'completed')->whereBetween('paid_at', [$from, $to])->sum('amount');
        $soon = now()->addDays(7);

        return $this->ok([
            'businesses' => [
                'total' => $businesses->count(),
                'by_state' => $byState,
                'by_plan' => $byPlan,
                'new_7_days' => $businesses->where('created_at', '>=', now()->subDays(7))->count(),
                'new_30_days' => $businesses->where('created_at', '>=', now()->subDays(30))->count(),
            ],
            'money' => [
                'this_month' => $paid(now()->startOfMonth(), now()),
                'last_month' => $paid(now()->subMonthNoOverflow()->startOfMonth(), now()->subMonthNoOverflow()->endOfMonth()),
                'all_time' => (float) Payment::query()->where('status', 'completed')->sum('amount'),
                'monthly_recurring' => round($monthly, 2),
                'pending' => Payment::query()->where('status', 'pending')->count(),
                'currency' => 'TZS',
            ],
            'trials_ending' => $businesses
                ->filter(fn (Business $b) => $b->state()->value === 'trial' && $b->trial_ends_at && $b->trial_ends_at->lte($soon))
                ->sortBy('trial_ends_at')->take(10)->map(fn ($b) => Present::business($b))->values(),
            'overdue' => $businesses
                ->filter(fn (Business $b) => $b->state()->value === 'grace')
                ->sortBy(fn ($b) => $b->servedUntil())->take(10)->map(fn ($b) => Present::business($b))->values(),
            'setup_problems' => $businesses
                ->filter(fn (Business $b) => $b->status !== 'ready' && $b->created_at->lt(now()->subMinutes(5)))
                ->take(10)->map(fn ($b) => Present::business($b))->values(),
            'recent_businesses' => $businesses->sortByDesc('id')->take(6)->map(fn ($b) => Present::business($b))->values(),
            'recent_payments' => Payment::query()->with(['business', 'plan'])->latest('id')->limit(8)->get()->map(fn ($p) => Present::payment($p)),
        ]);
    }
}
