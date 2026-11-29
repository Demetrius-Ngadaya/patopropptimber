<?php

namespace App\Platform\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A Console sign-in. Only the sha256 of the token is stored; the token itself is in an httpOnly cookie. */
class AdminToken extends Model
{
    protected $table = 'platform_admin_tokens';

    protected $guarded = ['id'];

    protected $casts = [
        'last_used_at' => 'datetime',
        'expires_at' => 'datetime',
    ];

    public function getConnectionName(): ?string
    {
        return config('patopro.platform.connection');
    }

    public function admin(): BelongsTo
    {
        return $this->belongsTo(Admin::class);
    }

    public static function hash(string $token): string
    {
        return hash('sha256', $token);
    }
}
