<?php

namespace Tests\Feature\Platform;

use App\Platform\Provisioning\DirectAdminDatabaseCreator;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** DirectAdmin adds "<account>_" itself, so both the database and the user go without it. */
class DirectAdminCreatorTest extends TestCase
{
    public function test_names_are_sent_without_the_account_prefix(): void
    {
        config([
            'patopro.platform.provisioning.directadmin' => ['url' => 'https://da.test:2222', 'username' => 'shezonic', 'login_key' => 'key', 'verify_ssl' => true],
            'patopro.platform.business_database.username' => 'shezonic_pp_template',
        ]);
        Http::fake(['*' => Http::response('error=0&text=Database Created')]);

        (new DirectAdminDatabaseCreator)->create('shezonic_pp_shangwe_pharmacy');

        Http::assertSent(fn (Request $r) => $r->url() === 'https://da.test:2222/CMD_API_DATABASES'
            && $r['action'] === 'create'
            && $r['name'] === 'pp_shangwe_pharmacy'
            && $r['userlist'] === 'pp_template');
    }

    public function test_a_directadmin_refusal_is_reported(): void
    {
        config([
            'patopro.platform.provisioning.directadmin' => ['url' => 'https://da.test:2222', 'username' => 'shezonic', 'login_key' => 'key', 'verify_ssl' => true],
            'patopro.platform.business_database.username' => 'shezonic_pp_template',
        ]);
        Http::fake(['*' => Http::response('error=1&text=Error creating the database&details=Cannot find the user')]);

        $this->expectExceptionMessage('DirectAdmin could not create the database: Error creating the database Cannot find the user');
        (new DirectAdminDatabaseCreator)->create('shezonic_pp_x');
    }
}
