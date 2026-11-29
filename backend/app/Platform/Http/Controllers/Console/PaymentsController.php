<?php

namespace App\Platform\Http\Controllers\Console;

use App\Platform\Admin\Present;
use App\Platform\Billing\BillingService;
use App\Platform\Models\AuditLog;
use App\Platform\Models\Payment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Every package payment: AzamPay/Snippe pushes and payments recorded by hand. */
class PaymentsController extends ConsoleController
{
    /** GET platform/console/payments?status=&gateway=&search=&from=&to= */
    public function index(Request $request): JsonResponse
    {
        $query = Payment::query()->with(['business', 'plan']);
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }
        if ($gateway = $request->query('gateway')) {
            $query->where('gateway', $gateway);
        }
        if ($id = $request->integer('business_id')) {
            $query->where('business_id', $id);
        }
        if ($search = trim((string) $request->query('search'))) {
            $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $search).'%';
            $query->where(fn ($q) => $q->where('number', 'like', $like)->orWhere('phone', 'like', $like)->orWhere('gateway_reference', 'like', $like)
                ->orWhereHas('business', fn ($b) => $b->where('name', 'like', $like)->orWhere('slug', 'like', $like)));
        }
        if ($from = $request->date('from')) {
            $query->where('created_at', '>=', $from->startOfDay());
        }
        if ($to = $request->date('to')) {
            $query->where('created_at', '<=', $to->endOfDay());
        }

        $received = (float) (clone $query)->where('status', 'completed')->sum('amount');
        $page = $query->latest('id')->paginate($this->perPage($request))->through(fn (Payment $p) => Present::payment($p));

        return $this->paginated($page, ['summary' => ['received' => $received, 'currency' => 'TZS']]);
    }

    /** POST platform/console/payments/{payment}/check — ask the gateway again now. */
    public function check(Request $request, Payment $payment, BillingService $billing): JsonResponse
    {
        $before = $payment->status;
        $payment = $billing->refresh($payment)->load(['business', 'plan']);
        if ($payment->status !== $before) {
            AuditLog::record($this->admin($request), 'payment.check', $payment->business, ['number' => $payment->number, 'from' => $before, 'to' => $payment->status]);
        }

        return $this->ok(Present::payment($payment), match ($payment->status) {
            'completed' => __('Paid. The package has been extended.'),
            'pending' => __('Still waiting for the payer to confirm.'),
            default => __('Not paid: :reason', ['reason' => $payment->failure_reason ?? $payment->status]),
        });
    }
}
