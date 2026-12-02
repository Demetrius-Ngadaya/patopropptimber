<?php

namespace Tests\Feature;

use App\Exceptions\BusinessException;
use App\Models\Core\ErrorReport;
use App\Models\Core\Role;
use App\Models\Core\User;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

/** The Software Engineer's error log: who met which error, where, when and doing what. */
class ErrorReportTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Route::middleware(['api', 'auth:sanctum'])->prefix('api/v1/admin')->name('admin.')->group(function () {
            Route::post('/test-sales', fn () => throw new RuntimeException('Boom on sale 512'))->name('sales.store');
            Route::post('/test-stock', fn () => throw new BusinessException('Not enough stock.', 'INSUFFICIENT_STOCK'))->name('stock.adjust');
        });
        $this->app['router']->getRoutes()->refreshNameLookups();
    }

    private function developer(): User
    {
        return $this->staff(Role::DEVELOPER_SLUG, null, ['all_branches' => true]);
    }

    public function test_a_crash_is_recorded_with_who_where_and_what(): void
    {
        $cashier = $this->staff('cashier');
        Sanctum::actingAs($cashier);

        $this->postJson('/api/v1/admin/test-sales', ['total' => 5000, 'password' => 'secret-value'], [
            'X-Page' => rawurlencode('/admin/pos'),
            'X-Action' => rawurlencode('Hifadhi mauzo'),
        ])->assertStatus(500);

        $error = ErrorReport::query()->sole();
        $this->assertSame('server', $error->source);
        $this->assertSame('error', $error->level);
        $this->assertSame(500, $error->status);
        $this->assertSame('Boom on sale 512', $error->message);
        $this->assertSame($cashier->id, $error->user_id);
        $this->assertSame($cashier->name, $error->user_name);
        $this->assertSame('/admin/pos', $error->page);
        $this->assertSame('Clicked “Hifadhi mauzo” · Adding sales', $error->action);
        $this->assertSame('POST', $error->method);
        $this->assertSame('/api/v1/admin/test-sales', $error->path);
        $this->assertNotNull($error->file);
        $this->assertNotNull($error->trace);
        $this->assertSame(5000, $error->context['input']['total']);
        $this->assertSame('[hidden]', $error->context['input']['password']);

        // The same person, the same error, minutes later: one entry, counted twice.
        $this->postJson('/api/v1/admin/test-sales', [])->assertStatus(500);
        $this->assertSame(1, ErrorReport::query()->count());
        $this->assertSame(2, ErrorReport::query()->value('repeats'));
    }

    public function test_refusals_shown_to_signed_in_people_are_warnings(): void
    {
        Sanctum::actingAs($this->staff('cashier'));

        $this->postJson('/api/v1/admin/test-stock')->assertStatus(422);
        $this->getJson('/api/v1/admin/system/modules')->assertNotFound(); // not a Software Engineer

        $errors = ErrorReport::query()->orderBy('id')->get();
        $this->assertCount(2, $errors);
        $this->assertSame(['warning', 'warning'], $errors->pluck('level')->all());
        $this->assertSame('INSUFFICIENT_STOCK', $errors[0]->code);
        $this->assertSame(404, $errors[1]->status);
        $this->assertNull($errors[0]->trace);
    }

    public function test_form_mistakes_and_guests_knocking_are_not_errors(): void
    {
        $this->getJson('/api/v1/admin/products')->assertUnauthorized();
        $this->getJson('/api/v1/no-such-address')->assertNotFound();

        Sanctum::actingAs($this->staff('super-admin'));
        $this->postJson('/api/v1/admin/branches', [])->assertUnprocessable();

        $this->assertSame(0, ErrorReport::query()->count());
    }

    public function test_the_website_and_the_app_report_screen_errors(): void
    {
        $customer = User::factory()->customer()->create();
        Sanctum::actingAs($customer);

        $this->postJson('/api/v1/errors/report', [
            'kind' => 'crash', 'name' => 'TypeError', 'message' => "Cannot read properties of undefined (reading 'price')",
            'stack' => 'at ProductCard (app.js:10:5)', 'page' => '/shop/products/12', 'app_version' => 'web',
            'breadcrumbs' => ['Opened /shop', 'Clicked “Add to cart”'],
        ])->assertStatus(202);

        $this->postJson('/api/v1/errors/report', ['message' => 'Network request failed', 'kind' => 'request', 'method' => 'GET', 'path' => 'shop/cart', 'status' => 0, 'page' => 'Cart'],
            ['X-Requested-With' => 'PatoProMobile'])->assertStatus(202);

        [$web, $mobile] = ErrorReport::query()->orderBy('id')->get()->all();
        $this->assertSame('web', $web->source);
        $this->assertSame('TypeError', $web->exception);
        $this->assertSame('Clicked “Add to cart”', $web->action);
        $this->assertSame($customer->id, $web->user_id);
        $this->assertSame('customer', $web->user_type);
        $this->assertSame('mobile', $mobile->source);

        $this->postJson('/api/v1/errors/report', [])->assertUnprocessable();
    }

    public function test_only_the_software_engineer_reads_and_solves_errors(): void
    {
        Sanctum::actingAs($this->staff('cashier'));
        $this->postJson('/api/v1/admin/test-sales')->assertStatus(500);
        $id = ErrorReport::query()->value('id');

        Sanctum::actingAs($this->staff('super-admin'));
        $this->getJson('/api/v1/admin/system/errors')->assertNotFound();
        $this->getJson("/api/v1/admin/system/errors/$id")->assertNotFound();

        Sanctum::actingAs($dev = $this->developer());
        // The super admin's two knocks on the hidden pages are refusals; the crash is the one error.
        $this->getJson('/api/v1/admin/system/errors')->assertOk()
            ->assertJsonPath('summary.open', 3)
            ->assertJsonPath('summary.open_errors', 1);
        $this->getJson('/api/v1/admin/system/errors?level=warning')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('data.0.status', 404);
        $this->getJson('/api/v1/admin/system/errors?level=error')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.message', 'Boom on sale 512')
            ->assertJsonPath('data.0.action', 'Adding sales');
        $this->getJson("/api/v1/admin/system/errors/$id")->assertOk()
            ->assertJsonPath('data.same.times', 1)
            ->assertJsonPath('data.route', 'admin.sales.store');

        $this->postJson("/api/v1/admin/system/errors/$id/resolve", ['note' => 'Fixed in the sale screen'])->assertOk()->assertJsonPath('data.solved', 1);
        $this->getJson('/api/v1/admin/system/errors?level=error')->assertOk()->assertJsonPath('summary.open_errors', 0)->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/admin/system/errors?status=solved')->assertOk()->assertJsonPath('data.0.resolved_by', $dev->name);

        $this->postJson("/api/v1/admin/system/errors/$id/reopen")->assertOk();
        $this->assertNull(ErrorReport::query()->find($id)->resolved_at);
    }

    public function test_old_errors_are_pruned(): void
    {
        Sanctum::actingAs($this->staff('cashier'));
        $this->postJson('/api/v1/admin/test-sales')->assertStatus(500);
        ErrorReport::query()->update(['occurred_at' => now()->subDays(100)]);

        $this->artisan('mauzo:prune-errors')->assertSuccessful();
        $this->assertSame(0, ErrorReport::query()->count());
    }
}
