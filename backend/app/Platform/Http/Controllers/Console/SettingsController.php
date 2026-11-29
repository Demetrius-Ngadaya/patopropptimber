<?php

namespace App\Platform\Http\Controllers\Console;

use App\Exceptions\BusinessException;
use App\Platform\Billing\BillingService;
use App\Platform\Models\AuditLog;
use App\Platform\Models\Setting;
use App\Platform\Support\PlatformMail;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** How businesses pay (gateways), and a look at the SMS and email set-up. Keys stay in .env. */
class SettingsController extends ConsoleController
{
    /** GET platform/console/settings */
    public function show(BillingService $billing, PlatformMail $mail): JsonResponse
    {
        return $this->ok($this->state($billing, $mail));
    }

    /** PUT platform/console/settings/billing {gateways[], default, customer_choice} (owners) */
    public function billing(Request $request, BillingService $billing, PlatformMail $mail): JsonResponse
    {
        $known = array_keys($billing->gateways());
        $data = $request->validate([
            'gateways' => ['present', 'array'],
            'gateways.*' => [Rule::in($known)],
            'default' => ['required', Rule::in($known)],
            'customer_choice' => ['required', 'boolean'],
        ]);
        $gateways = array_values(array_unique($data['gateways']));
        if (! in_array($data['default'], $gateways, true)) {
            throw new BusinessException(__('The main gateway must be one of the gateways offered.'), 'DEFAULT_NOT_OFFERED', 422);
        }

        $before = ['gateways' => $billing->enabledKeys(), 'default' => $billing->defaultKey(), 'customer_choice' => $billing->customerChoice()];
        Setting::put('billing.gateways', $gateways);
        Setting::put('billing.default', $data['default']);
        Setting::put('billing.customer_choice', (bool) $data['customer_choice']);
        AuditLog::record($this->admin($request), 'settings.billing', null, ['before' => $before, 'after' => ['gateways' => $gateways, 'default' => $data['default'], 'customer_choice' => (bool) $data['customer_choice']]]);

        $state = $this->state($billing, $mail);
        $message = $state['billing']['offered'] ? __('Payment settings saved.') : __('Saved, but businesses cannot pay now: no offered gateway has its keys in .env.');

        return $this->ok($state, $message);
    }

    private function state(BillingService $billing, PlatformMail $mail): array
    {
        return [
            'billing' => [
                'gateways' => collect($billing->gateways())->map(fn ($g, $key) => [
                    'key' => $key,
                    'label' => $g->label(),
                    'enabled' => in_array($key, $billing->enabledKeys(), true),
                    'configured' => $g->configured(),
                ])->values(),
                'default' => $billing->defaultKey() ?? (string) Setting::get('billing.default', config('patopro.platform.billing.default')),
                'customer_choice' => $billing->customerChoice(),
                'offered' => $billing->offeredKeys(),
            ],
            'messages' => [
                'sms' => (bool) config('mauzo.sms.enabled') && (string) config('mauzo.sms.token') !== '',
                'sms_sender' => config('mauzo.sms.sender_id'),
                'email' => $mail->enabled() && config('mail.default') !== 'log',
                'email_from' => config('mail.from.address'),
            ],
            'platform' => [
                'url' => config('patopro.platform.url'),
                'trial_days' => (int) config('patopro.platform.subscription.trial_days'),
                'grace_days' => (int) config('patopro.platform.subscription.grace_days'),
                'two_step' => (bool) config('patopro.platform.console.two_step'),
                'provisioning' => config('patopro.platform.provisioning.driver'),
            ],
        ];
    }
}
