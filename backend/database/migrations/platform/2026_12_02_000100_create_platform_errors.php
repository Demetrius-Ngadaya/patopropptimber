<?php

use App\Support\Errors\ErrorReportTable;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Errors from every business on the platform, read in the Console (Errors). */
return new class extends Migration
{
    public function getConnection(): ?string
    {
        return config('patopro.platform.connection');
    }

    public function up(): void
    {
        Schema::create('platform_errors', fn (Blueprint $table) => ErrorReportTable::columns($table));
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_errors');
    }
};
