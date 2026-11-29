<?php

namespace App\Platform\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** What a Console user changed, and when (central database). */
class AuditLog extends Model
{
    protected $table = 'platform_audit';

    protected $guarded = ['id'];

    protected $casts = ['details' => 'array'];

    public function getConnectionName(): ?string
    {
        return config('patopro.platform.connection');
    }

    public function admin(): BelongsTo
    {
        return $this->belongsTo(Admin::class);
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class);
    }

    public static function record(?Admin $admin, string $action, ?Business $business = null, array $details = []): self
    {
        return static::query()->create([
            'admin_id' => $admin?->id,
            'action' => $action,
            'business_id' => $business?->id,
            'details' => $details ?: null,
            'ip' => app()->runningInConsole() ? null : request()->ip(),
        ]);
    }

    public function toConsoleArray(): array
    {
        return [
            'id' => $this->id,
            'action' => $this->action,
            'admin' => $this->admin?->name,
            'business' => $this->business ? ['id' => $this->business->id, 'slug' => $this->business->slug, 'name' => $this->business->name] : null,
            'details' => $this->details,
            'ip' => $this->ip,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
