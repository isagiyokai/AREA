-- The promotion notification trigger is server-owned and schema-qualifies
-- its only table reference. An empty search path prevents object shadowing.
CREATE OR REPLACE FUNCTION public.area_notify_grade_promotion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.notifications (
    recipient_id,
    actor_id,
    notification_type,
    message
  )
  VALUES (
    NEW.user_id,
    NULL,
    'grade_promotion',
    'You have moved up: ' || NEW.previous_grade || ' → ' || NEW.new_grade ||
    '. Your new grade is now part of your AREA record.'
  );
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.area_notify_grade_promotion()
FROM PUBLIC, anon, authenticated;
