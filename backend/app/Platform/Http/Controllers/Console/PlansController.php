<?php

namespace App\Platform\Http\Controllers\Console;

use App\Platform\Models\AuditLog;
use App\Platform\Models\Plan;
use App\Platform\Support\Features;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** The packages: prices, what is in them, their limits, and which one is "Most popular". */
class PlansController extends ConsoleController
{
    /** GET platform/console/plans */
    public function index(): JsonResponse
    {
        $plans = Plan::query()->withCount('businesses')->orderBy('sort_order')->orderBy('price_monthly')->get();

        return $this->ok([
            'plans' => $plans->map(fn (Plan $p) => $this->present($p))->values(),
            'features' => collect(Features::all())->map(fn ($label, $key) => ['key' => $key, 'label' => __($label)])->values(),
            'limits' => collect(Features::LIMITS)->map(fn ($label, $key) => ['key' => $key, 'label' => __($label)])->values(),
            'default_trial_days' => (int) config('patopro.platform.subscription.trial_days'),
        ]);
    }

    /** POST platform/console/plans */
    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request, null);
        $plan = DB::connection(config('patopro.platform.connection'))->transaction(fn () => $this->save(new Plan, $data));
        AuditLog::record($this->admin($request), 'plan.create', null, ['code' => $plan->code, 'name' => $plan->name]);

        return $this->created($this->present($plan->loadCount('businesses')), __('Package :name added.', ['name' => $plan->name]));
    }

    /** PUT platform/console/plans/{plan} */
    public function update(Request $request, Plan $plan): JsonResponse
    {
        $data = $this->validated($request, $plan);
        $before = $this->present($plan);
        $plan = DB::connection(config('patopro.platform.connection'))->transaction(fn () => $this->save($plan, $data));
        $after = $this->present($plan->loadCount('businesses'));
        $changed = collect($after)->filter(fn ($v, $k) => ($before[$k] ?? null) !== $v && ! in_array($k, ['businesses_count'], true))->keys()->all();
        AuditLog::record($this->admin($request), 'plan.update', null, ['code' => $plan->code, 'changed' => $changed]);

        return $this->ok($after, __('Package :name saved.', ['name' => $plan->name]));
    }

    private function validated(Request $request, ?Plan $plan): array
    {
        $featureKeys = array_merge(['*'], array_keys(Features::all()));

        return $request->validate([
            'code' => $plan ? ['prohibited'] : ['required', 'string', 'max:40', 'regex:/^[a-z0-9][a-z0-9-]*$/', Rule::unique(Plan::class, 'code')],
            'name' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:500'],
            'price_monthly' => ['required', 'numeric', 'min:0', 'max:100000000'],
            'price_yearly' => ['required', 'numeric', 'min:0', 'max:1000000000'],
            'trial_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'features' => ['present', 'array'],
            'features.*' => ['string', Rule::in($featureKeys)],
            'limits' => ['present', 'array'],
            'limits.*' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'is_active' => ['required', 'boolean'],
            'is_public' => ['required', 'boolean'],
            'is_recommended' => ['required', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:1000'],
        ]);
    }

    private function save(Plan $plan, array $data): Plan
    {
        $features = array_values(array_unique($data['features']));
        $limits = [];
        foreach (array_keys(Features::LIMITS) as $key) {
            $value = $data['limits'][$key] ?? null;
            $limits[$key] = $value === null || $value === '' ? null : (int) $value; // empty: no limit
        }

        $plan->fill([
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'price_monthly' => $data['price_monthly'],
            'price_yearly' => $data['price_yearly'],
            'trial_days' => $data['trial_days'] ?? null,
            'features' => in_array('*', $features, true) ? ['*'] : $features,
            'limits' => $limits,
            'is_active' => $data['is_active'],
            'is_public' => $data['is_public'],
            'is_recommended' => $data['is_recommended'],
            'sort_order' => $data['sort_order'] ?? $plan->sort_order ?? 0,
        ]);
        if (! $plan->exists) {
            $plan->code = $data['code'];
        }
        $plan->save();

        // Only one package is "Most popular".
        if ($plan->is_recommended) {
            Plan::query()->whereKeyNot($plan->id)->where('is_recommended', true)->update(['is_recommended' => false]);
        }

        return $plan;
    }

    private function present(Plan $p): array
    {
        return [
            'id' => $p->id,
            'code' => $p->code,
            'name' => $p->name,
            'description' => $p->description,
            'price_monthly' => (float) $p->price_monthly,
            'price_yearly' => (float) $p->price_yearly,
            'currency' => $p->currency,
            'trial_days' => $p->trial_days,
            'features' => array_values((array) $p->features),
            'limits' => (array) $p->limits,
            'is_active' => (bool) $p->is_active,
            'is_public' => (bool) $p->is_public,
            'is_recommended' => (bool) $p->is_recommended,
            'sort_order' => (int) $p->sort_order,
            'businesses_count' => (int) ($p->businesses_count ?? 0),
        ];
    }
}
