# Guardian setup for FinviseAI

Support must verify the adult's age, identity, authority for the player aged 13–17, consent and control of the registered account before activation or PIN recovery. Use an approved process, for example an in-person review of original documents. Never solicit document uploads through support or collect the child's information during signup. Do not approve based on an email or checkbox alone. Stop if verification fails.

A trusted operator in the Supabase SQL editor can issue one code after verification. Substitute the verified adult's account UUID obtained in Authentication. Give the code privately to that adult. Do not paste it in tickets, logs or chat. A newly issued code revokes the previous PIN and session grant.

    select private.issue_family_code('VERIFIED_ACCOUNT_UUID'::uuid);

The adult enters this code on the locked screen within 30 minutes, chooses a private 6–12 digit PIN and consents to supervised sharing. Five invalid attempts cause a 15-minute cooldown. Subsequent sessions require the PIN. Lock via Profile → Lock sharing. To revoke access immediately on a confirmed withdrawal, invalidate the grant and PIN without issuing another code.

    update private.family_access set approved_at=null,token_hash=null,expires=null,pin_hash=null,until_at=null,unlocked_session=null where uid='VERIFIED_ACCOUNT_UUID'::uuid;

The PIN is a sharing control, not identity proof. The local age screen is self-declared. Review all actual data flows, SDKs, content, child privacy and the verification process before publishing. Browser tests use mocked network responses. No actual family is verified by running the tests.
