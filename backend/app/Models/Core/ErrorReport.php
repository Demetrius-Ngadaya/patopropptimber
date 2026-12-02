<?php

namespace App\Models\Core;

use App\Platform\Support\BusinessManager;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * One error a person met. Platform mode: the central database (platform_errors),
 * all businesses together. Single mode: this business's database (error_reports).
 */
class ErrorReport extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'context' => 'array',
        'occurred_at' => 'datetime',
        'last_seen_at' => 'datetime',
        'resolved_at' => 'datetime',
        'repeats' => 'integer',
        'status' => 'integer',
        'line' => 'integer',
    ];

    public function getTable(): string
    {
        return BusinessManager::platformMode() ? 'platform_errors' : 'error_reports';
    }

    public function getConnectionName(): ?string
    {
        return BusinessManager::platformMode() ? config('patopro.platform.connection') : parent::getConnectionName();
    }

    public function scopeOpen(Builder $query): Builder
    {
        return $query->whereNull('resolved_at');
    }

    /** The short form for lists. */
    public function toListArray(): array
    {
        return [
            'id' => $this->id,
            'business' => $this->business_id ? ['id' => $this->business_id, 'name' => $this->business_name] : null,
            'source' => $this->source,
            'level' => $this->level,
            'status' => $this->status,
            'code' => $this->code,
            'exception' => $this->exception ? class_basename($this->exception) : null,
            'message' => mb_strimwidth((string) $this->message, 0, 300, '…'),
            'page' => $this->page,
            'action' => $this->action,
            'user' => $this->user_name ? ['id' => $this->user_id, 'name' => $this->user_name, 'username' => $this->username, 'role' => $this->user_role, 'type' => $this->user_type] : null,
            'repeats' => $this->repeats,
            'occurred_at' => $this->occurred_at?->toIso8601String(),
            'last_seen_at' => ($this->last_seen_at ?? $this->occurred_at)?->toIso8601String(),
            'resolved_at' => $this->resolved_at?->toIso8601String(),
            'resolved_by' => $this->resolved_by,
        ];
    }

    /** Everything, for the detail page. */
    public function toDetailArray(): array
    {
        return $this->toListArray() + [
            'message_full' => $this->message,
            'exception_class' => $this->exception,
            'file' => $this->file,
            'line' => $this->line,
            'trace' => $this->trace,
            'method' => $this->method,
            'path' => $this->path,
            'route' => $this->route,
            'ip' => $this->ip,
            'user_agent' => $this->user_agent,
            'app_version' => $this->app_version,
            'context' => $this->context,
            'fingerprint' => $this->fingerprint,
            'resolution_note' => $this->resolution_note,
        ];
    }
}
