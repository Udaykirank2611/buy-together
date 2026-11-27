do $$
declare definition text; previous text := 'when joined=capacity then ''Full'''; replacement text := 'when "claimedPieces"=quantity or joined=capacity then ''Full''';
begin
 select pg_get_functiondef('public.moderate_unmoderated(text,jsonb)'::regprocedure) into definition;
 if position(previous in definition)=0 then raise exception 'Offer approval rule differs from the expected definition.'; end if;
 execute replace(definition,previous,replacement);
end $$;