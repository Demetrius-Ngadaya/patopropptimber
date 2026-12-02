<?php

namespace App\Support\Errors;

use Illuminate\Database\Schema\Blueprint;

/**
 * The columns of the error log. The same table lives in the central database
 * (platform mode: platform_errors, every business) and in the business's own
 * database (single mode: error_reports), so both migrations share this.
 */
final class ErrorReportTable
{
    public static function columns(Blueprint $table): void
    {
        $table->id();
        $table->unsignedBigInteger('business_id')->nullable()->index(); // platform mode; null in single mode
        $table->string('business_name', 160)->nullable();
        $table->string('source', 12)->index();                // server | web | mobile | background
        $table->string('level', 10)->index();                 // error (crash) | warning (refused / shown to the user)
        $table->unsignedSmallInteger('status')->nullable();   // HTTP status the user got
        $table->string('code', 60)->nullable();               // the app's own error code, e.g. INSUFFICIENT_STOCK
        $table->string('exception', 190)->nullable();
        $table->text('message');
        $table->string('file', 255)->nullable();
        $table->unsignedInteger('line')->nullable();
        $table->mediumText('trace')->nullable();
        $table->string('method', 8)->nullable();
        $table->string('path', 255)->nullable();
        $table->string('route', 120)->nullable();
        $table->string('page', 255)->nullable();              // the screen the person was on
        $table->string('action', 255)->nullable();            // what they were doing, in words
        $table->unsignedBigInteger('user_id')->nullable()->index();
        $table->string('user_name', 120)->nullable();
        $table->string('username', 80)->nullable();
        $table->string('user_role', 80)->nullable();
        $table->string('user_type', 20)->nullable();          // staff | customer | guest | console
        $table->string('ip', 45)->nullable();
        $table->string('user_agent', 255)->nullable();
        $table->string('app_version', 40)->nullable();
        $table->json('context')->nullable();                  // the form data (no passwords), the last clicks, the device
        $table->string('fingerprint', 40)->index();           // the same mistake gets the same fingerprint
        $table->unsignedInteger('repeats')->default(1);       // the same person hitting it again within minutes
        $table->dateTime('occurred_at')->index();
        $table->dateTime('last_seen_at')->nullable();
        $table->dateTime('resolved_at')->nullable()->index();
        $table->string('resolved_by', 120)->nullable();
        $table->string('resolution_note', 500)->nullable();
        $table->timestamps();
    }
}
