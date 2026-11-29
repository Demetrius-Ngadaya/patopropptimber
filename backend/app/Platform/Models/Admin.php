<?php

namespace App\Platform\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * A SHEZONI staff member who signs in to the PatoPro Console (central database).
 * owner: everything, including packages, payment settings and other staff.
 * staff: businesses and payments.
 *
 * @property string $name
 * @property string $email
 * @property string|null $phone
 * @property string $role
 * @property bool $is_active
 * @property Carbon|null $login_code_expires_at
 */
class Admin extends Model
{
    public const ROLES = ['owner', 'staff'];

    protected $table = 'platform_admins';

    protected $guarded = ['id'];

    protected $hidden = ['password', 'login_challenge', 'login_code_hash'];

    protected $casts = [
        'password' => 'hashed',
        'is_active' => 'boolean',
        'login_attempts' => 'integer',
        'login_code_expires_at' => 'datetime',
        'last_login_at' => 'datetime',
    ];

    public function getConnectionName(): ?string
    {
        return config('patopro.platform.connection');
    }

    public function tokens(): HasMany
    {
        return $this->hasMany(AdminToken::class);
    }

    public function isOwner(): bool
    {
        return $this->role === 'owner';
    }

    public function toConsoleArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'role' => $this->role,
            'is_active' => $this->is_active,
            'last_login_at' => $this->last_login_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
