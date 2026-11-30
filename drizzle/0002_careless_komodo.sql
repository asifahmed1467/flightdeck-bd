ALTER TABLE "bookings" ADD COLUMN "request_hash" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "passengers" ADD COLUMN "seat_no" text;--> statement-breakpoint
ALTER TABLE "passengers" ADD COLUMN "class_code" "cabin_class" DEFAULT 'LITE' NOT NULL;--> statement-breakpoint
ALTER TABLE "passengers" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;