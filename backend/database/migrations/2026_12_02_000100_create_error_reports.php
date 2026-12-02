<?php

use App\Support\Errors\ErrorReportTable;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Every error a person met (crashes, and the refusals they were shown), with who,
 * where, when and what they were doing. Single mode keeps it here; on the platform
 * errors go to the central database instead (platform_errors) and this stays empty.
 * Only the Software Engineer sees it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('error_reports', fn (Blueprint $table) => ErrorReportTable::columns($table));
    }

    public function down(): void
    {
        Schema::dropIfExists('error_reports');
    }
};
