<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The PatoPro Console: SHEZONI staff (Software Engineers), their sign-ins, and a
 * record of every change they make to a business, package or setting.
 */
return new class extends Migration
{
    public function getConnection(): ?string
    {
        return config('patopro.platform.connection');
    }

    public function up(): void
    {
        Schema::create('platform_admins', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120);
            $table->string('email', 160)->unique();
            $table->string('phone', 20)->nullable();             // 255XXXXXXXXX, for the sign-in code
            $table->string('password');
            $table->string('role', 20)->default('staff');        // owner | staff
            $table->boolean('is_active')->default(true);
            $table->string('login_challenge', 64)->nullable()->index(); // sha256 of the step-2 ticket
            $table->string('login_code_hash')->nullable();
            $table->dateTime('login_code_expires_at')->nullable();
            $table->unsignedTinyInteger('login_attempts')->default(0);
            $table->dateTime('last_login_at')->nullable();
            $table->string('last_login_ip', 45)->nullable();
            $table->timestamps();
        });

        Schema::create('platform_admin_tokens', function (Blueprint $table) {
            $table->id();
            $table->foreignId('admin_id')->constrained('platform_admins')->cascadeOnDelete();
            $table->string('token_hash', 64)->unique();          // sha256 of the token in the cookie
            $table->string('ip', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->dateTime('last_used_at')->nullable();
            $table->dateTime('expires_at');
            $table->timestamps();
        });

        Schema::create('platform_audit', function (Blueprint $table) {
            $table->id();
            $table->foreignId('admin_id')->nullable()->constrained('platform_admins')->nullOnDelete();
            $table->string('action', 60)->index();               // business.extend, plan.update, login…
            $table->foreignId('business_id')->nullable()->constrained('platform_businesses')->nullOnDelete();
            $table->json('details')->nullable();
            $table->string('ip', 45)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_audit');
        Schema::dropIfExists('platform_admin_tokens');
        Schema::dropIfExists('platform_admins');
    }
};
