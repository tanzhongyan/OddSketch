ALTER TABLE "ad_entries" ADD CONSTRAINT "ad_entries_id_campaign_uniq" UNIQUE("id","campaign_id");--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_ad_low_campaign_fk" FOREIGN KEY ("ad_low_id","campaign_id") REFERENCES "public"."ad_entries"("id","campaign_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_ad_high_campaign_fk" FOREIGN KEY ("ad_high_id","campaign_id") REFERENCES "public"."ad_entries"("id","campaign_id") ON DELETE cascade ON UPDATE no action;
