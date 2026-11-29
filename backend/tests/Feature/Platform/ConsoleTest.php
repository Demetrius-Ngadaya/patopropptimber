<?php

namespace Tests\Feature\Platform;

use App\Platform\Models\Admin;
use App\Platform\Models\AuditLog;
use App\Platform\Models\Business;
use App\Platform\Models\Plan;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

/** The PatoPro Console: SHEZONI staff sign in and manage businesses, packages and payments. */
class ConsoleTest extends PlatformTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config(['mauzo.sms.enabled' => true, 'mauzo.sms.token' => 'test-token']);
        Http::fake(['*' => Http::response(['status' => 'success'])]);
    }

    private function owner(array $overrides = []): Admin
    {
        return Admin::query()->create(array_merge([
            'name' => 'Demetrius', 'email' => 'dev@shezoni.test', 'phone' => '255712000111',
            'password' => 'Siri123456', 'role' => 'owner', 'is_active' => true,
        ], $overrides));
    }

    private function lastSmsCode(): string
    {
        $last = collect(Http::recorded())->map(fn ($pair) => $pair[0])->filter(fn (Request $r) => str_contains($r['message'] ?? '', 'Console'))->last();
        preg_match('/\b(\d{6})\b/', (string) $last['message'], $m);

        return $m[1];
    }

    /** Signs in through both steps; returns the Authorization header. */
    private function signIn(string $email = 'dev@shezoni.test', string $password = 'Siri123456'): array
    {
        $ticket = $this->postJson('/api/v1/platform/console/login', ['email' => $email, 'password' => $password])->assertOk()->json('data.ticket');
        $token = $this->postJson('/api/v1/platform/console/login/verify', ['ticket' => $ticket, 'code' => $this->lastSmsCode()])->assertOk()->json('data.token');

        return ['Authorization' => "Bearer $token"];
    }

    public function test_signing_in_takes_a_password_and_a_code(): void
    {
        $this->owner();

        $this->postJson('/api/v1/platform/console/login', ['email' => 'dev@shezoni.test', 'password' => 'wrong-password'])->assertStatus(422)->assertJsonPath('code', 'INVALID_LOGIN');

        $start = $this->postJson('/api/v1/platform/console/login', ['email' => 'DEV@shezoni.test', 'password' => 'Siri123456'])->assertOk()
            ->assertJsonPath('data.two_step', true)
            ->assertJsonPath('data.sent_via', ['sms', 'email'])
            ->assertJsonMissingPath('data.token');
        $ticket = $start->json('data.ticket');

        $this->postJson('/api/v1/platform/console/login/verify', ['ticket' => $ticket, 'code' => '000000'])->assertStatus(422)->assertJsonPath('code', 'WRONG_CODE');
        $token = $this->postJson('/api/v1/platform/console/login/verify', ['ticket' => $ticket, 'code' => $this->lastSmsCode()])->assertOk()
            ->assertJsonPath('data.admin.email', 'dev@shezoni.test')
            ->json('data.token');

        // The ticket works once.
        $this->postJson('/api/v1/platform/console/login/verify', ['ticket' => $ticket, 'code' => '123456'])->assertStatus(422)->assertJsonPath('code', 'TICKET_INVALID');

        $this->getJson('/api/v1/platform/console/me', ['Authorization' => "Bearer $token"])->assertOk()->assertJsonPath('data.admin.role', 'owner');
        $this->postJson('/api/v1/platform/console/logout', [], ['Authorization' => "Bearer $token"])->assertOk();
        $this->getJson('/api/v1/platform/console/me', ['Authorization' => "Bearer $token"])->assertStatus(401);
    }

    public function test_the_console_is_closed_without_a_console_sign_in(): void
    {
        $this->getJson('/api/v1/platform/console/dashboard')->assertStatus(401);
        $this->getJson('/api/v1/platform/console/businesses', ['Authorization' => 'Bearer not-a-token'])->assertStatus(401);

        // A switched-off user is out at once.
        $admin = $this->owner();
        $headers = $this->signIn();
        $admin->update(['is_active' => false]);
        $this->getJson('/api/v1/platform/console/dashboard', $headers)->assertStatus(401);
    }

    public function test_the_dashboard_and_business_list(): void
    {
        $this->owner();
        $headers = $this->signIn();
        $this->business('duka-la-juma', 'Duka la Juma', 'biashara', ['trial_ends_at' => now()->addDays(3)]);
        $this->business('mama-ntilie', 'Mama Ntilie', 'starter', ['paid_until' => now()->subDays(2), 'trial_ends_at' => now()->subDays(40)]);

        $this->getJson('/api/v1/platform/console/dashboard', $headers)->assertOk()
            ->assertJsonPath('data.businesses.total', 2)
            ->assertJsonPath('data.businesses.by_state.trial', 1)
            ->assertJsonPath('data.businesses.by_state.grace', 1)
            ->assertJsonPath('data.trials_ending.0.slug', 'duka-la-juma')
            ->assertJsonPath('data.overdue.0.slug', 'mama-ntilie');

        $this->getJson('/api/v1/platform/console/businesses?search=juma', $headers)->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.slug', 'duka-la-juma');
        $this->getJson('/api/v1/platform/console/businesses?state=grace', $headers)->assertOk()->assertJsonPath('data.0.slug', 'mama-ntilie');

        $id = Business::query()->where('slug', 'duka-la-juma')->value('id');
        $show = $this->getJson("/api/v1/platform/console/businesses/$id", $headers)->assertOk()->assertJsonPath('data.business.plan.code', 'biashara');
        $this->assertIsInt($show->json('data.usage.users')); // read from the business's own database
        $this->assertIsInt($show->json('data.usage.products'));
    }

    public function test_extending_suspending_and_recording_a_payment(): void
    {
        $this->owner();
        $headers = $this->signIn();
        $business = $this->business('duka-la-juma', 'Duka la Juma', 'biashara', ['trial_ends_at' => now()->addDays(2)]);
        $base = "/api/v1/platform/console/businesses/{$business->id}";

        $this->postJson("$base/extend", ['days' => 10, 'note' => 'Asked for more time'], $headers)->assertOk()->assertJsonPath('data.state', 'trial');
        $this->assertTrue($business->refresh()->trial_ends_at->between(now()->addDays(11), now()->addDays(13)));

        $this->postJson("$base/suspend", ['reason' => 'Test'], $headers)->assertOk()->assertJsonPath('data.state', 'suspended');
        $this->getJson('/api/v1/public/settings', ['X-Business' => 'duka-la-juma'])->assertStatus(403)->assertJsonPath('code', 'BUSINESS_SUSPENDED');
        $this->postJson("$base/resume", [], $headers)->assertOk()->assertJsonPath('data.state', 'trial');

        $premium = Plan::query()->where('code', 'premium')->value('id');
        $paid = $this->postJson("$base/payments", ['plan_id' => $premium, 'billing_cycle' => 'monthly', 'amount' => 75000, 'note' => 'CRDB ref 123'], $headers)->assertOk()
            ->assertJsonPath('data.payment.status', 'completed')
            ->assertJsonPath('data.payment.gateway', 'manual')
            ->assertJsonPath('data.business.plan.code', 'premium');
        $this->assertSame('Demetrius', $paid->json('data.payment.recorded_by'));
        // Paid from the end of the trial, so the trial days are kept.
        $this->assertTrue($business->refresh()->paid_until->gt(now()->addDays(35)));

        $this->assertSame(['business.extend', 'business.suspend', 'business.resume', 'business.payment'],
            AuditLog::query()->where('business_id', $business->id)->orderBy('id')->pluck('action')->all());
    }

    public function test_packages_and_settings_are_for_owners(): void
    {
        $this->owner();
        $this->owner(['name' => 'Asha', 'email' => 'asha@shezoni.test', 'phone' => '255712000222', 'role' => 'staff']);
        $staff = $this->signIn('asha@shezoni.test');
        $owner = $this->signIn();

        $plan = Plan::query()->where('code', 'professional')->firstOrFail();
        $payload = [
            'name' => 'Professional', 'description' => null, 'price_monthly' => 60000, 'price_yearly' => 600000, 'trial_days' => null,
            'features' => ['voice', 'online_shop'], 'limits' => ['users' => 10, 'branches' => 3, 'products' => null, 'sms_per_month' => 500],
            'is_active' => true, 'is_public' => true, 'is_recommended' => true, 'sort_order' => 4,
        ];

        $this->getJson('/api/v1/platform/console/plans', $staff)->assertOk(); // staff may look
        $this->putJson("/api/v1/platform/console/plans/{$plan->id}", $payload, $staff)->assertStatus(403)->assertJsonPath('code', 'OWNER_ONLY');

        $this->putJson("/api/v1/platform/console/plans/{$plan->id}", $payload, $owner)->assertOk()
            ->assertJsonPath('data.price_monthly', 60000.0)
            ->assertJsonPath('data.limits.products', null);
        // Only one package is "Most popular".
        $this->assertSame(['professional'], Plan::query()->where('is_recommended', true)->pluck('code')->all());

        $this->putJson('/api/v1/platform/console/settings/billing', ['gateways' => ['azampay'], 'default' => 'snippe', 'customer_choice' => false], $owner)
            ->assertStatus(422)->assertJsonPath('code', 'DEFAULT_NOT_OFFERED');
        $this->putJson('/api/v1/platform/console/settings/billing', ['gateways' => ['azampay', 'snippe'], 'default' => 'snippe', 'customer_choice' => true], $owner)
            ->assertOk()->assertJsonPath('data.billing.customer_choice', true);

        $this->postJson('/api/v1/platform/console/admins', ['name' => 'X', 'email' => 'x@shezoni.test', 'role' => 'staff', 'password' => 'Siri123456'], $staff)->assertStatus(403);
        $this->postJson('/api/v1/platform/console/admins', ['name' => 'Baraka', 'email' => 'baraka@shezoni.test', 'role' => 'staff', 'password' => 'Siri123456'], $owner)->assertCreated();
    }

    public function test_the_last_owner_cannot_be_switched_off(): void
    {
        $me = $this->owner();
        $headers = $this->signIn();

        $this->patchJson("/api/v1/platform/console/admins/{$me->id}", ['is_active' => false], $headers)->assertStatus(422)->assertJsonPath('code', 'SELF');
    }
}
