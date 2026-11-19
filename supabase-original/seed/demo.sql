-- Optional, fictional analyst/test fixtures. This schema is deliberately outside
-- the Data API. It never modifies Auth accounts, public listings or verification.
begin;
create schema if not exists buytogether_demo;
revoke all on schema buytogether_demo from public,anon,authenticated;
create table if not exists buytogether_demo.fixtures (
 entity text not null, id uuid not null, data jsonb not null check(data->'fictional'='true'::jsonb),
 primary key(entity,id)
);
revoke all on buytogether_demo.fixtures from public,anon,authenticated;
create or replace function buytogether_demo.fixture_id(entity text,n integer) returns uuid
 language sql immutable as $$select md5('BuyTogether fictional exhibit/'||entity||'/'||n)::uuid$$;
revoke all on function buytogether_demo.fixture_id(text,integer) from public,anon,authenticated;

do $$
declare
 cities text[]=array['Hyderabad','Bengaluru','Chennai','Pune','Mumbai','Delhi'];
 first_names text[]=array['Aarav','Diya','Isha','Kabir','Meera','Arjun','Kavya','Nikhil','Ananya','Rohan'];
 last_names text[]=array['Rao','Sen','Iyer','Shah','Menon','Kapoor'];
 models text[]=array['Hyundai Creta SX','Kia Seltos HTX','Mahindra XUV 3XO AX5','Tata Nexon Creative','Maruti Suzuki Fronx Delta+','Honda City VX','Royal Enfield Classic 350','Honda Activa','TVS Apache RTR','Bajaj Pulsar','Yamaha R15','Ather 450X','Lenovo IdeaPad Slim','Double Door Refrigerator','Oak Dining Table'];
 splits text[]=array['Nike Air Max','Adidas Essentials T-Shirts','Samsung Galaxy Buds FE','Pantry Essentials Family Pack','Weekend Perfume Trio','Whey Protein Multi-Pack','Coffee Tasting Gift Box','Home Cleaning Essentials','Linen Cushion Set'];
 kinds text[]=array['Fashion','Fashion','Electronics','Groceries','Beauty','Fitness','Groceries','Home Appliances','Furniture'];
 prices int[]=array[4995,1499,6999,950,1500,2199,850,649,1100];
 totals numeric[]=array[4995,2098.60,10998,2280,3000,5499,1299,999,1699];quantities int[]=array[2,2,2,3,3,3,2,2,2];
 branches text[]=array['Juniper','Maple','Cedar','Willow','Birch','Elm'];
 i int;j int; idx int; entity_name text; key uuid;value jsonb;cat text;
begin
 foreach entity_name in array array['profile','offer','group','dealership','quote','notification','conversation','message','activity'] loop
 for i in 0..(case entity_name when 'profile' then 59 when 'offer' then 49 when 'group' then 34 when 'dealership' then 11 when 'quote' then 24 when 'notification' then 99 when 'activity' then 59 when 'conversation' then 3 else 7 end) loop
 key=buytogether_demo.fixture_id(entity_name,i);
 case entity_name
 when 'profile' then value=jsonb_build_object('name',first_names[1+i%10]||' '||last_names[1+i/10],'city',cities[1+i%6],'verified',false);
 when 'offer' then idx=1+i%9;value=jsonb_build_object('title',splits[idx],'category',kinds[idx],'city',cities[case when i<12 then 1 else 1+i%6 end],'ownerId',buytogether_demo.fixture_id('profile',i%60),'originalPrice',prices[idx],'totalPrice',totals[idx],'quantity',quantities[idx],'capacity',quantities[idx],'joined',1,'expiresAt',now()+make_interval(days=>4+(i%30)));
 when 'group' then idx=1+i%15;cat=case when idx<=6 then 'Cars' when idx<=12 then 'Bikes and Scooters' when idx=13 then 'Electronics' when idx=14 then 'Home Appliances' else 'Furniture' end;
 value=jsonb_build_object('title',models[idx],'category',cat,'city',cities[case when i<15 then 1 else 1+i%6 end],'ownerId',buytogether_demo.fixture_id('profile',i%60),'capacity',10,'joined',case when i%5=2 then 10 else 1+i%8 end,'targetDiscount',case when idx<=6 then 40000 else 5000 end,'windowDays',30,'status',case when i%5=2 then 'Quotes Received' else 'Recruiting' end);
 when 'dealership' then value=jsonb_build_object('name',branches[1+i%6]||case when i<6 then ' Motors' else ' Collective' end,'location',cities[1+i%6],'status','fictional demonstration');
 when 'quote' then j=2+5*(i%7);value=jsonb_build_object('groupId',buytogether_demo.fixture_id('group',j),'dealerId',buytogether_demo.fixture_id('dealership',i%12),'product',models[1+j%15],'basePrice',100000+i*10000,'discount',4000+i*100,'charges',1000,'taxes',0,'insurance',0,'finalAmount',97000+i*9900,'minimumBuyers',10,'validUntil',now()+interval '21 days','terms','Fictional illustration. Insurance and registration excluded.');
 when 'notification' then value=jsonb_build_object('userId',buytogether_demo.fixture_id('profile',i%60),'title','New local buying group','body',models[1+i%15],'groupId',buytogether_demo.fixture_id('group',i%35),'read',i%3=0);
 when 'conversation' then value=jsonb_build_object('kind','direct','members',jsonb_build_array(buytogether_demo.fixture_id('profile',i),buytogether_demo.fixture_id('profile',i+4)));
 when 'message' then value=jsonb_build_object('conversationId',buytogether_demo.fixture_id('conversation',i%4),'senderId',buytogether_demo.fixture_id('profile',i),'body',case when i<4 then 'Which store would you like to meet at?' else 'Let us confirm the offer at the store counter.' end);
 else value=jsonb_build_object('userId',buytogether_demo.fixture_id('profile',i%60),'body','Joined the BuyTogether community');
 end case;
 insert into buytogether_demo.fixtures values(entity_name,key,value||jsonb_build_object('fictional',true,'createdAt',now()-make_interval(days=>i%42))) on conflict do nothing;
 end loop;
 end loop;
end $$;
commit;
