<?php

use App\Platform\Admin\AuthenticateAdmin;
use App\Platform\Http\Controllers\BillingController;
use App\Platform\Http\Controllers\Console;
use App\Platform\Http\Controllers\PlansController;
use App\Platform\Http\Controllers\PlatformWebhookController;
use App\Platform\Http\Controllers\SignupController;
use Illuminate\Support\Facades\Route;

/*
| The platform itself (patopro.shezoni.com), PATOPRO_MODE=platform only.
| No business is chosen for these (IdentifyBusiness lets platform/* through).
*/
Route::prefix('platform')->name('platform.')->group(function () {
    Route::get('/plans', [PlansController::class, 'index'])->middleware('throttle:public')->name('plans');

    Route::post('/signup/check-address', [SignupController::class, 'checkAddress'])->middleware('throttle:30,1')->name('signup.check');
    Route::post('/signup', [SignupController::class, 'start'])->middleware('throttle:10,60')->name('signup.start');
    Route::get('/signup/{signup}', [SignupController::class, 'show'])->middleware('throttle:60,1')->name('signup.show');
    Route::post('/signup/{signup}/resend', [SignupController::class, 'resend'])->middleware('throttle:10,60')->name('signup.resend');
    Route::post('/signup/{signup}/verify', [SignupController::class, 'verify'])->middleware('throttle:20,10')->name('signup.verify');

    // Gateways confirming package payments (each payment is checked with the gateway, not trusted).
    Route::post('/webhooks/azampay/{secret}', [PlatformWebhookController::class, 'azampay'])->middleware('throttle:120,1')->name('webhooks.azampay');
    Route::post('/webhooks/snippe', [PlatformWebhookController::class, 'snippe'])->middleware('throttle:120,1')->name('webhooks.snippe');

    // A business paying for its package: X-Business header and a staff sign-in. Allowed while read-only.
    Route::middleware(['auth:sanctum', 'staff'])->prefix('billing')->name('billing.')->group(function () {
        Route::get('/', [BillingController::class, 'show'])->middleware('permission:settings.view')->name('show');
        Route::post('/pay', [BillingController::class, 'pay'])->middleware(['permission:settings.update', 'throttle:10,1'])->name('pay');
        Route::get('/payments/{number}', [BillingController::class, 'payment'])->middleware('permission:settings.view')->name('payment');
    });

    // The PatoPro Console (patopro.shezoni.com/console): SHEZONI staff only, with their own sign-in.
    Route::prefix('console')->name('console.')->group(function () {
        Route::post('/login', [Console\AuthController::class, 'login'])->middleware('throttle:10,15')->name('login');
        Route::post('/login/verify', [Console\AuthController::class, 'verify'])->middleware('throttle:20,15')->name('login.verify');

        Route::middleware([AuthenticateAdmin::class, 'throttle:240,1'])->group(function () {
            Route::get('/me', [Console\AuthController::class, 'me'])->name('me');
            Route::post('/logout', [Console\AuthController::class, 'logout'])->name('logout');
            Route::put('/me/password', [Console\AuthController::class, 'password'])->middleware('throttle:10,15')->name('password');

            Route::get('/dashboard', [Console\DashboardController::class, 'index'])->name('dashboard');

            Route::get('/businesses', [Console\BusinessesController::class, 'index'])->name('businesses.index');
            Route::get('/businesses/{business}', [Console\BusinessesController::class, 'show'])->whereNumber('business')->name('businesses.show');
            Route::patch('/businesses/{business}', [Console\BusinessesController::class, 'update'])->whereNumber('business')->name('businesses.update');
            Route::post('/businesses/{business}/extend', [Console\BusinessesController::class, 'extend'])->whereNumber('business')->name('businesses.extend');
            Route::post('/businesses/{business}/plan', [Console\BusinessesController::class, 'changePlan'])->whereNumber('business')->name('businesses.plan');
            Route::post('/businesses/{business}/suspend', [Console\BusinessesController::class, 'suspend'])->whereNumber('business')->name('businesses.suspend');
            Route::post('/businesses/{business}/resume', [Console\BusinessesController::class, 'resume'])->whereNumber('business')->name('businesses.resume');
            Route::post('/businesses/{business}/payments', [Console\BusinessesController::class, 'recordPayment'])->whereNumber('business')->name('businesses.payment');
            Route::post('/businesses/{business}/enter', [Console\BusinessesController::class, 'enter'])->whereNumber('business')->middleware('throttle:30,10')->name('businesses.enter');
            Route::post('/businesses/{business}/features', [Console\BusinessesController::class, 'updateFeatures'])->whereNumber('business')->name('businesses.features');
            Route::post('/businesses/{business}/setup', [Console\BusinessesController::class, 'retrySetup'])->whereNumber('business')->name('businesses.setup');
            Route::post('/businesses/{business}/message', [Console\BusinessesController::class, 'message'])->whereNumber('business')->middleware('throttle:20,10')->name('businesses.message');

            Route::get('/payments', [Console\PaymentsController::class, 'index'])->name('payments.index');
            Route::post('/payments/{payment}/check', [Console\PaymentsController::class, 'check'])->whereNumber('payment')->name('payments.check');

            Route::get('/plans', [Console\PlansController::class, 'index'])->name('plans.index');
            Route::get('/settings', [Console\SettingsController::class, 'show'])->name('settings');
            Route::get('/activity', [Console\ActivityController::class, 'index'])->name('activity');

            // Errors people met, in every business.
            Route::get('/errors', [Console\ErrorsController::class, 'index'])->name('errors.index');
            Route::get('/errors/{error}', [Console\ErrorsController::class, 'show'])->whereNumber('error')->name('errors.show');
            Route::post('/errors/{error}/resolve', [Console\ErrorsController::class, 'resolve'])->whereNumber('error')->name('errors.resolve');
            Route::post('/errors/{error}/reopen', [Console\ErrorsController::class, 'reopen'])->whereNumber('error')->name('errors.reopen');

            // Owners only: packages, payment settings and Console staff.
            Route::middleware(AuthenticateAdmin::class.':owner')->group(function () {
                Route::post('/plans', [Console\PlansController::class, 'store'])->name('plans.store');
                Route::put('/plans/{plan}', [Console\PlansController::class, 'update'])->whereNumber('plan')->name('plans.update');
                Route::put('/settings/billing', [Console\SettingsController::class, 'billing'])->name('settings.billing');
                Route::get('/admins', [Console\AdminsController::class, 'index'])->name('admins.index');
                Route::post('/admins', [Console\AdminsController::class, 'store'])->name('admins.store');
                Route::patch('/admins/{admin}', [Console\AdminsController::class, 'update'])->whereNumber('admin')->name('admins.update');
            });
        });
    });
});
