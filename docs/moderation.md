# FinviseAI moderation queue

Use the restricted Supabase SQL Editor as a trusted operator. No report details are published to other members. Check the queue regularly and prioritize urgent child safety and threat reports. There are no automatic email alerts. Also check the privacy inbox for guardian requests and appeals.

    select id,category,kind,item,subject,note,submitted from private.safety_reports
    where reviewed is null order by (category='Child safety') desc,submitted;
    select * from private.privacy_inbox order by received_at desc;

Review the record by its item UUID in public.trials, public.tournaments, public.selection_letters, academy.schools, academy.posts or public.profiles, as indicated by kind. Treat notes as untrusted user content. Never share a reporter's identity. Do not solicit, copy or redistribute sexual material involving children. Restrict access promptly, escalate imminent harm to emergency services and follow applicable child protection and reporting obligations with qualified personnel.

For a verified ticket use one of these statements replacing TICKET with its numeric id. Removal applies to a listing, announcement or letter. Use restriction for a member. Do not run sample decisions without review.

    select private.review_safety(TICKET,'Content removed');
    select private.review_safety(TICKET,'Member restricted');
    select private.review_safety(TICKET,'No violation found');

Review results appear under Profile → Safety centre. Restrictions limit discovery, publishing and new contact. Shared history, evidence, existing memberships and financial records are preserved. For severe violations also review associated storage, active sessions and Auth access. Check for other reports before lifting a restriction on verified appeal. Document the decision, remove only the affected private.safety_removed row or reset the relevant private.safety_members.suspended flag and update the original report outcome. Do not disable protected mode without verifying adult authority. Remove expired notes and evidence after resolving appeals and required retention periods.
