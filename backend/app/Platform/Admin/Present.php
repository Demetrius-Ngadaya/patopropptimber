<?php

namespace App\Platform\Admin;

use App\Platform\Models\Business;
use App\Platform\Models\Payment;

/** How the Console shows businesses and payments. */
final class Present
{
    public static function business(Business $b): array
    {
        $state = $b->state();
        $until = $b->servedUntil();

        return [
            'id' => $b->id,
            'slug' => $b->slug,
            'name' => $b->name,
            'owner_name' => $b->owner_name,
            'phone' => $b->phone,
            'email' => $b->email,
            'plan' => $b->plan ? ['id' => $b->plan->id, 'code' => $b->plan->code, 'name' => $b->plan->name] : null,
            'billing_cycle' => $b->billing_cycle,
            'state' => $state->value,
            'state_label' => $state->label(),
            'setup' => $b->status, // provisioning | ready | failed
            'setup_error' => $b->meta['error'] ?? null,
            'setup_attempts' => (int) ($b->meta['attempts'] ?? 0),
            'trial_ends_at' => $b->trial_ends_at?->toIso8601String(),
            'paid_until' => $b->paid_until?->toIso8601String(),
            'served_until' => $until?->toIso8601String(),
            'days_left' => $until ? (int) floor(now()->diffInDays($until, false)) : null,
            'suspended_at' => $b->suspended_at?->toIso8601String(),
            'suspended_reason' => $b->suspended_reason,
            'source' => $b->meta['source'] ?? null,
            'url' => $b->url(),
            'created_at' => $b->created_at?->toIso8601String(),
        ];
    }

    public static function payment(Payment $p): array
    {
        return $p->toPublicArray() + [
            'id' => $p->id,
            'business' => $p->business ? ['id' => $p->business->id, 'slug' => $p->business->slug, 'name' => $p->business->name] : null,
            'gateway_reference' => $p->gateway_reference,
            'recorded_by' => $p->recorded_by,
            'note' => $p->note,
            'checked_at' => $p->checked_at?->toIso8601String(),
        ];
    }
}
