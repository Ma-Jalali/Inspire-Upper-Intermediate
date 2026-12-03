-- How many days a message stays in the app, chosen by the teacher in the register's Messages tab (Days column).
alter table acct_msgs add column if not exists days int not null default 14;
alter table acct_msgs drop constraint if exists acct_msgs_days_check;
alter table acct_msgs add constraint acct_msgs_days_check check (days between 1 and 30);
