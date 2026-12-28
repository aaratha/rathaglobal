// Deploy via `supabase functions deploy delete-account` (keep JWT
// verification on - do NOT pass --no-verify-jwt: this function must only
// ever run for a signed-in caller, and only ever deletes that caller).
// No secrets to set: SUPABASE_URL, SUPABASE_ANON_KEY and
// SUPABASE_SERVICE_ROLE_KEY are reserved and injected by the runtime.
//
// Called from AccountView.vue via
// supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE' } }),
// which forwards the signed-in user's JWT as the Authorization header.
//
// A browser can't delete its own auth user, so this does it with the
// service role, for the user the JWT belongs to and nobody else - the
// request body never names a user. Deleting the auth user is what
// propagates through the database (see the "Account deletion" section at
// the end of supabase/schema.sql):
//   - profiles row: deleted (on delete cascade)
//   - purchases with no Stripe payment (Open Access grants, made at signup
//     before Dec 28, 2026 or by hand; Enterprise seat grants): deleted by the on_auth_user_deleted trigger
//   - purchases paid through Stripe: kept with user_id set to null, as the
//     accounting record the Privacy Notice says we keep for 7 years
//   - license_seats.user_id and licenses.purchased_by: set to null (the
//     licence belongs to whoever bought it; reassigning a seat stays manual)
//   - Supabase Auth's own sessions and identities: removed by Auth itself
// Nothing in Storage is per user (stamped downloads are made on the fly),
// and nothing in Stripe is touched.
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405)
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return jsonResponse({ error: 'Not signed in.' }, 401)
    }

    // Resolve the caller from their own JWT, never from the request body.
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) {
      return jsonResponse({ error: 'Not signed in.' }, 401)
    }
    const user = userData.user

    // Backstop for the typed confirmation on the account page, so a stray
    // call with a valid session can't delete an account by accident.
    const body = await req.json().catch(() => null)
    if (body?.confirm !== 'DELETE') {
      return jsonResponse({ error: 'Type DELETE to confirm.' }, 400)
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    // Hard delete (shouldSoftDelete defaults to false), so the database's
    // on-delete rules and trigger run now.
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user.id)
    if (deleteError) {
      console.error('delete-account: deleteUser failed', user.id, deleteError)
      return jsonResponse(
        {
          error:
            "We couldn't delete your account. Please try again, or email contact@rathaglobal.com.",
        },
        500,
      )
    }

    console.log('delete-account: deleted user', user.id)
    return jsonResponse({ deleted: true })
  } catch (error) {
    console.error('delete-account: unexpected error', error)
    return jsonResponse(
      {
        error:
          "We couldn't delete your account. Please try again, or email contact@rathaglobal.com.",
      },
      500,
    )
  }
})
