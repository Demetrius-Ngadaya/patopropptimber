<?php

namespace App\Platform\Http\Controllers\Console;

use App\Http\Controllers\Controller;
use App\Platform\Models\Admin;
use Illuminate\Http\Request;

abstract class ConsoleController extends Controller
{
    /** The signed-in Console user (set by AuthenticateAdmin). */
    protected function admin(Request $request): Admin
    {
        return $request->attributes->get('console_admin');
    }
}
