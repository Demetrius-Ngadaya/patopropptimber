<?php

namespace App\Platform\Http\Controllers\Console;

use App\Exceptions\BusinessException;
use App\Models\Catalog\Product;
use App\Models\Core\Branch;
use App\Models\Core\User;
use App\Models\Sales\Sale;
use App\Platform\Admin\EnterBusiness;
use App\Platform\Admin\Present;
use App\Platform\Billing\BillingService;
use App\Platform\Models\AuditLog;
use App\Platform\Models\Business;
use App\Platform\Models\Payment;
use App\Platform\Models\Plan;
use App\Platform\Models\Signup;
use App\Platform\Provisioning\BusinessProvisioner;
use App\Platform\Support\BusinessManager;
use App\Platform\Support\Features;
use App\Platform\Support\PlanAccess;
use App\Platform\Support\PlatformMail;
use App\Platform\Support\PlatformSms;
use App\Services\Core\SmsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Throwable;

/** The businesses on the platform: find, look at, and manage their subscription. */
class BusinessesController extends ConsoleController
{
    /** GET platform/console/businesses?search=&state=&plan=&setup= */
    public function index(Request $request): JsonResponse
    {
        $query = Business::query()->with('plan');
        if ($search = trim((string) $request->query('search'))) {
            $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $search).'%';
            $digits = preg_replace('/\D/', '', $search);
            $query->where(function ($q) use ($like, $digits) {
                $q->where('name', 'like', $like)->orWhere('slug', 'like', $like)->orWhere('owner_name', 'like', $like)->orWhere('email', 'like', $like);
                if (strlen($digits) >= 4) {
                    $q->orWhere('phone', 'like', '%'.substr($digits, -9).'%');
                }
            });
        }
        if ($plan = $request->query('plan')) {
            $query->whereHas('plan', fn ($q) => $q->where('code', $plan));
        }
        if ($setup = $request->query('setup')) {
            $query->where('status', $setup);
        }

        $rows = $query->latest('id')->get()->map(fn (Business $b) => Present::business($b));
        if ($state = $request->query('state')) {
            $rows = $rows->where('state', $state)->values(); // worked out from dates, not stored
        }

        $per = $this->perPage($request);
        $page = max(1, (int) $request->integer('page', 1));

        return response()->json([
            'success' => true,
            'data' => $rows->forPage($page, $per)->values(),
            'meta' => ['current_page' => $page, 'last_page' => max(1, (int) ceil($rows->count() / $per)), 'per_page' => $per, 'total' => $rows->count()],
        ]);
    }

    /** GET platform/console/businesses/{business} */
    public function show(Business $business, BusinessManager $manager): JsonResponse
    {
        $business->load('plan');

        return $this->ok([
            'business' => Present::business($business),
            'usage' => $this->usage($business, $manager),
            'limits' => $business->plan ? (array) $business->plan->limits : [],
            'features' => $this->features($business),
            'payments' => Payment::query()->with(['business', 'plan'])->where('business_id', $business->id)->latest('id')->limit(50)->get()->map(fn ($p) => Present::payment($p)),
            'activity' => AuditLog::query()->with(['admin', 'business'])->where('business_id', $business->id)->latest('id')->limit(30)->get()->map->toConsoleArray(),
        ]);
    }

    /** PATCH platform/console/businesses/{business} — contact details. */
    public function update(Request $request, Business $business): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'owner_name' => ['sometimes', 'nullable', 'string', 'max:120'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:20'],
            'email' => ['sometimes', 'nullable', 'email', 'max:160'],
        ]);
        if (! empty($data['phone'])) {
            $data['phone'] = SmsService::normalizePhone($data['phone']) ?: throw new BusinessException(__('Enter a valid phone number.'), 'BAD_PHONE', 422);
        }
        $before = $business->only(array_keys($data));
        $business->update($data);
        AuditLog::record($this->admin($request), 'business.update', $business, ['before' => $before, 'after' => $data]);

        return $this->ok(Present::business($business->refresh()), __('Saved.'));
    }

    /** POST platform/console/businesses/{business}/extend {days, note} — free days (trial, or paid period if it has paid before). */
    public function extend(Request $request, Business $business): JsonResponse
    {
        $data = $request->validate(['days' => ['required', 'integer', 'min:1', 'max:366'], 'note' => ['required', 'string', 'max:255']]);

        $field = $business->paid_until ? 'paid_until' : 'trial_ends_at';
        $from = $business->{$field} && $business->{$field}->isFuture() ? $business->{$field}->copy() : now()->endOfDay();
        $meta = (array) $business->meta;
        unset($meta['reminded']);
        $business->forceFill([$field => $from->addDays($data['days']), 'meta' => $meta])->save();

        AuditLog::record($this->admin($request), 'business.extend', $business, ['days' => $data['days'], 'field' => $field, 'until' => $business->{$field}->toDateString(), 'note' => $data['note']]);

        return $this->ok(Present::business($business->refresh()->load('plan')), __(':name now runs until :date.', ['name' => $business->name, 'date' => $business->{$field}->format('d/m/Y')]));
    }

    /** POST platform/console/businesses/{business}/plan {plan_id, billing_cycle} — change package now, no payment. */
    public function changePlan(Request $request, Business $business): JsonResponse
    {
        $data = $request->validate([
            'plan_id' => ['required', 'integer', Rule::exists(Plan::class, 'id')],
            'billing_cycle' => ['required', Rule::in(['monthly', 'yearly'])],
        ]);
        $old = $business->plan?->name;
        $business->update($data);
        $business->load('plan');
        AuditLog::record($this->admin($request), 'business.plan', $business, ['from' => $old, 'to' => $business->plan->name, 'cycle' => $data['billing_cycle']]);

        return $this->ok(Present::business($business), __(':name is now on :plan.', ['name' => $business->name, 'plan' => $business->plan->name]));
    }

    /** POST platform/console/businesses/{business}/suspend {reason} */
    public function suspend(Request $request, Business $business): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:255']]);
        $business->forceFill(['suspended_at' => now(), 'suspended_reason' => $data['reason']])->save();
        AuditLog::record($this->admin($request), 'business.suspend', $business, $data);

        return $this->ok(Present::business($business->refresh()->load('plan')), __(':name is suspended. Its people cannot sign in until you resume it.', ['name' => $business->name]));
    }

    /** POST platform/console/businesses/{business}/resume */
    public function resume(Request $request, Business $business): JsonResponse
    {
        $business->forceFill(['suspended_at' => null, 'suspended_reason' => null])->save();
        AuditLog::record($this->admin($request), 'business.resume', $business);

        return $this->ok(Present::business($business->refresh()->load('plan')), __(':name is open again.', ['name' => $business->name]));
    }

    /** POST platform/console/businesses/{business}/payments {plan_id, billing_cycle, amount, note} — cash or bank. */
    public function recordPayment(Request $request, Business $business, BillingService $billing): JsonResponse
    {
        $data = $request->validate([
            'plan_id' => ['required', 'integer', Rule::exists(Plan::class, 'id')],
            'billing_cycle' => ['required', Rule::in(['monthly', 'yearly'])],
            'amount' => ['required', 'numeric', 'min:0', 'max:100000000'],
            'note' => ['required', 'string', 'max:255'],
        ]);
        $admin = $this->admin($request);
        $plan = Plan::query()->findOrFail($data['plan_id']);
        $payment = $billing->recordManual($business, $plan, $data['billing_cycle'], (float) $data['amount'], $admin->name, $data['note']);
        AuditLog::record($admin, 'business.payment', $business, ['number' => $payment->number, 'amount' => (float) $payment->amount, 'plan' => $plan->name, 'cycle' => $data['billing_cycle'], 'note' => $data['note']]);

        return $this->ok([
            'business' => Present::business($business->refresh()->load('plan')),
            'payment' => Present::payment($payment->load(['business', 'plan'])),
        ], __('Payment :number recorded. :name is paid until :date.', ['number' => $payment->number, 'name' => $business->name, 'date' => $payment->period_to?->format('d/m/Y')]));
    }

    /** POST platform/console/businesses/{business}/setup — try creating its database again. */
    public function retrySetup(Request $request, Business $business, BusinessProvisioner $provisioner): JsonResponse
    {
        if ($business->status === 'ready') {
            return $this->ok(Present::business($business->load('plan')), __('This business is already set up.'));
        }
        $signup = Signup::query()->where('business_id', $business->id)->first();
        if (! $signup) {
            throw new BusinessException(__('This business was added on the server. Run php artisan platform:business:create again for it.'), 'NO_SIGNUP', 422);
        }
        $meta = (array) $business->meta;
        $meta['attempts'] = 0;
        $business->forceFill(['meta' => $meta])->save();
        AuditLog::record($this->admin($request), 'business.setup', $business);

        try {
            @set_time_limit(300);
            if ($provisioner->provision($business, $signup->owner())) {
                $signup->sendWelcome($business->refresh());
            }
        } catch (Throwable) {
            // the error is saved on the business and shown
        }
        $business->refresh()->load('plan');

        return $this->ok(Present::business($business), $business->status === 'ready' ? __('The business is set up and the owner has been told.') : __('Setup failed again. See the error below.'));
    }

    /** POST platform/console/businesses/{business}/message {message} — SMS (and email) to the owner. */
    public function message(Request $request, Business $business, PlatformSms $sms, PlatformMail $mail): JsonResponse
    {
        $data = $request->validate(['message' => ['required', 'string', 'max:300']]);
        $bySms = $business->phone ? $sms->send($business->phone, $data['message']) : false;
        $byMail = $mail->send($business->email, __('Message from SHEZONI PatoPro'), $data['message']."\n\nSHEZONI PatoPro");
        if (! $bySms && ! $byMail) {
            throw new BusinessException(__('The message could not be sent by SMS or email.'), 'NOT_SENT', 503);
        }
        AuditLog::record($this->admin($request), 'business.message', $business, ['message' => $data['message'], 'sms' => $bySms, 'email' => $byMail]);

        return $this->ok(null, $bySms && $byMail ? __('Sent by SMS and email.') : ($bySms ? __('Sent by SMS.') : __('Sent by email.')));
    }

    /**
     * POST platform/console/businesses/{business}/enter {mode: view|fix, reason}
     * Open the business as SHEZONI support, hidden from its own logs, recorded here.
     */
    public function enter(Request $request, Business $business, EnterBusiness $entry): JsonResponse
    {
        $data = $request->validate(['mode' => ['required', Rule::in(['view', 'fix'])], 'reason' => ['required', 'string', 'min:3', 'max:255']]);
        $admin = $this->admin($request);
        if ($data['mode'] === 'fix' && ! $admin->isOwner()) {
            throw new BusinessException(__('Only a Console owner can open a business to make changes. Open it to view instead.'), 'OWNER_ONLY', 403);
        }

        return $this->ok($entry->enter($admin, $business, $data['mode'], $data['reason'], (string) $request->ip(), $request->userAgent()),
            __('Opening :name…', ['name' => $business->name]));
    }

    /**
     * POST platform/console/businesses/{business}/features {add: [], remove: []}
     * Switch features on or off for this one business, on top of its package.
     */
    public function updateFeatures(Request $request, Business $business): JsonResponse
    {
        $known = array_keys(Features::all());
        $data = $request->validate([
            'add' => ['present', 'array'],
            'add.*' => ['string', Rule::in($known)],
            'remove' => ['present', 'array'],
            'remove.*' => ['string', Rule::in($known)],
        ]);
        $before = PlanAccess::overrides($business);

        $meta = (array) $business->meta;
        $add = array_values(array_unique($data['add']));
        $remove = array_values(array_diff(array_unique($data['remove']), $add));
        if ($add || $remove) {
            $meta['feature_overrides'] = ['add' => $add, 'remove' => $remove];
        } else {
            unset($meta['feature_overrides']); // back to exactly the package
        }
        $business->forceFill(['meta' => $meta])->save();

        AuditLog::record($this->admin($request), 'business.features', $business, [
            'added' => array_values(array_diff($add, $before[0])),
            'removed' => array_values(array_diff($remove, $before[1])),
            'now_add' => $add,
            'now_remove' => $remove,
        ]);

        return $this->ok(['features' => $this->features($business->refresh()->load('plan'))], __('Features saved for :name.', ['name' => $business->name]));
    }

    /** Every feature: in the package or not, and what SHEZONI changed for this business. */
    private function features(Business $business): array
    {
        $package = PlanAccess::fromPlan($business->plan);
        $effective = PlanAccess::forBusiness($business);
        [$add, $remove] = PlanAccess::overrides($business);

        return collect(Features::all())->map(fn ($label, $key) => [
            'key' => $key,
            'label' => __($label),
            'in_package' => $package->allows($key),
            'override' => in_array($key, $add, true) ? 'add' : (in_array($key, $remove, true) ? 'remove' : null),
            'on' => $effective->allows($key),
        ])->values()->all();
    }

    /** How much the business uses (read from its own database). */
    private function usage(Business $business, BusinessManager $manager): ?array
    {
        if ($business->status !== 'ready') {
            return null;
        }
        try {
            return $manager->run($business, fn () => [
                'users' => User::query()->where('type', User::TYPE_STAFF)->whereNotIn('id', User::developerIds())->count(),
                'branches' => Branch::query()->count(),
                'products' => Product::query()->count(),
                'sales_30_days' => Sale::query()->where('status', Sale::STATUS_COMPLETED)->where('sold_at', '>=', now()->subDays(30))->count(),
                'sales_total_30_days' => (float) Sale::query()->where('status', Sale::STATUS_COMPLETED)->where('sold_at', '>=', now()->subDays(30))->sum('total'),
                'last_sale_at' => Sale::query()->max('sold_at'),
            ]);
        } catch (Throwable $e) {
            report($e);

            return null;
        }
    }
}
