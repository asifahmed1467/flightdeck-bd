CREATE TYPE "public"."booking_status" AS ENUM('HELD', 'PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."cabin_class" AS ENUM('LITE', 'STD', 'POSH', 'BIZ');--> statement-breakpoint
CREATE TYPE "public"."doc_type" AS ENUM('NID', 'PASSPORT', 'BIRTH_CERT');--> statement-breakpoint
CREATE TYPE "public"."flight_status" AS ENUM('SCHEDULED', 'BOARDING', 'DEPARTED', 'ARRIVED', 'DELAYED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."locale" AS ENUM('en', 'bn');--> statement-breakpoint
CREATE TYPE "public"."passenger_type" AS ENUM('ADT', 'CHD', 'INF');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('INITIATED', 'VALIDATED', 'FAILED', 'CANCELLED', 'REFUNDED', 'REVIEW');--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"name_en" text NOT NULL,
	"name_bn" text,
	"password_hash" text,
	"locale" "locale" DEFAULT 'en' NOT NULL,
	"prefs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_email_lowercase" CHECK ("users"."email" = lower("users"."email"))
);
--> statement-breakpoint
CREATE TABLE "aircraft" (
	"tail" text PRIMARY KEY NOT NULL,
	"type_code" text NOT NULL,
	"livery_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "aircraft_types" (
	"code" text PRIMARY KEY NOT NULL,
	"name_en" text NOT NULL,
	"name_bn" text NOT NULL,
	"description_en" text NOT NULL,
	"description_bn" text NOT NULL,
	"kind" text NOT NULL,
	"specs" jsonb NOT NULL,
	"layout" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "airports" (
	"iata" text PRIMARY KEY NOT NULL,
	"name_en" text NOT NULL,
	"name_bn" text NOT NULL,
	"city_en" text NOT NULL,
	"city_bn" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"tz" text DEFAULT 'Asia/Dhaka' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fare_classes" (
	"code" "cabin_class" PRIMARY KEY NOT NULL,
	"name_en" text NOT NULL,
	"name_bn" text NOT NULL,
	"baggage_kg" integer NOT NULL,
	"rules" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fees" (
	"code" text PRIMARY KEY NOT NULL,
	"label_en" text NOT NULL,
	"label_bn" text NOT NULL,
	"amount_poisha" bigint NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "fees_amount_nonnegative" CHECK ("fees"."amount_poisha" >= 0)
);
--> statement-breakpoint
CREATE TABLE "routes" (
	"id" text PRIMARY KEY NOT NULL,
	"origin" text NOT NULL,
	"dest" text NOT NULL,
	"distance_km" integer NOT NULL,
	"bearing_deg" integer NOT NULL,
	"block_minutes" integer NOT NULL,
	"aircraft_type_code" text NOT NULL,
	"landmarks" jsonb NOT NULL,
	CONSTRAINT "routes_origin_dest_unique" UNIQUE("origin","dest"),
	CONSTRAINT "routes_distinct_airports" CHECK ("routes"."origin" <> "routes"."dest"),
	CONSTRAINT "routes_bearing_range" CHECK ("routes"."bearing_deg" >= 0 and "routes"."bearing_deg" < 360)
);
--> statement-breakpoint
CREATE TABLE "flight_fares" (
	"flight_id" uuid NOT NULL,
	"class_code" "cabin_class" NOT NULL,
	"base_poisha" bigint NOT NULL,
	"inventory" integer NOT NULL,
	CONSTRAINT "flight_fares_flight_id_class_code_pk" PRIMARY KEY("flight_id","class_code"),
	CONSTRAINT "flight_fares_nonnegative" CHECK ("flight_fares"."base_poisha" >= 0 and "flight_fares"."inventory" >= 0)
);
--> statement-breakpoint
CREATE TABLE "flights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"flight_no" text NOT NULL,
	"route_id" text NOT NULL,
	"aircraft_tail" text NOT NULL,
	"dep_at" timestamp with time zone NOT NULL,
	"arr_at" timestamp with time zone NOT NULL,
	"status" "flight_status" DEFAULT 'SCHEDULED' NOT NULL,
	"gate" text,
	CONSTRAINT "flights_number_departure_unique" UNIQUE("flight_no","dep_at"),
	CONSTRAINT "flights_arrives_after_departure" CHECK ("flights"."arr_at" > "flights"."dep_at")
);
--> statement-breakpoint
CREATE TABLE "seats" (
	"flight_id" uuid NOT NULL,
	"seat_no" text NOT NULL,
	"class_code" "cabin_class" NOT NULL,
	"features" text[] NOT NULL,
	"score" integer,
	"score_reasons" jsonb,
	CONSTRAINT "seats_flight_id_seat_no_pk" PRIMARY KEY("flight_id","seat_no")
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pnr" text NOT NULL,
	"user_id" uuid NOT NULL,
	"flight_id" uuid NOT NULL,
	"hold_id" uuid NOT NULL,
	"status" "booking_status" DEFAULT 'HELD' NOT NULL,
	"total_poisha" bigint NOT NULL,
	"currency" text DEFAULT 'BDT' NOT NULL,
	"price_lines" jsonb NOT NULL,
	"contact_email" text NOT NULL,
	"contact_phone" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"pay_by" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_pnr_unique" UNIQUE("pnr"),
	CONSTRAINT "bookings_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "bookings_currency_bdt" CHECK ("bookings"."currency" = 'BDT'),
	CONSTRAINT "bookings_total_nonnegative" CHECK ("bookings"."total_poisha" >= 0)
);
--> statement-breakpoint
CREATE TABLE "passengers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"full_name" text NOT NULL,
	"type" "passenger_type" NOT NULL,
	"dob" date,
	"doc_type" "doc_type",
	"doc_no_encrypted" text
);
--> statement-breakpoint
CREATE TABLE "payment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_event_id" text NOT NULL,
	"payload" jsonb NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "payment_events_provider_event_id_unique" UNIQUE("provider_event_id")
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"tran_id" text NOT NULL,
	"val_id" text,
	"amount_poisha" bigint NOT NULL,
	"status" "payment_status" DEFAULT 'INITIATED' NOT NULL,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_tran_id_unique" UNIQUE("tran_id"),
	CONSTRAINT "payments_amount_nonnegative" CHECK ("payments"."amount_poisha" >= 0)
);
--> statement-breakpoint
CREATE TABLE "seat_assignments" (
	"flight_id" uuid NOT NULL,
	"seat_no" text NOT NULL,
	"booking_id" uuid NOT NULL,
	"passenger_id" uuid NOT NULL,
	CONSTRAINT "seat_assignments_flight_seat_unique" UNIQUE("flight_id","seat_no"),
	CONSTRAINT "seat_assignments_passenger_unique" UNIQUE("passenger_id")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aircraft" ADD CONSTRAINT "aircraft_type_code_aircraft_types_code_fk" FOREIGN KEY ("type_code") REFERENCES "public"."aircraft_types"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routes" ADD CONSTRAINT "routes_origin_airports_iata_fk" FOREIGN KEY ("origin") REFERENCES "public"."airports"("iata") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routes" ADD CONSTRAINT "routes_dest_airports_iata_fk" FOREIGN KEY ("dest") REFERENCES "public"."airports"("iata") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routes" ADD CONSTRAINT "routes_aircraft_type_code_aircraft_types_code_fk" FOREIGN KEY ("aircraft_type_code") REFERENCES "public"."aircraft_types"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flight_fares" ADD CONSTRAINT "flight_fares_flight_id_flights_id_fk" FOREIGN KEY ("flight_id") REFERENCES "public"."flights"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flight_fares" ADD CONSTRAINT "flight_fares_class_code_fare_classes_code_fk" FOREIGN KEY ("class_code") REFERENCES "public"."fare_classes"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flights" ADD CONSTRAINT "flights_route_id_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."routes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flights" ADD CONSTRAINT "flights_aircraft_tail_aircraft_tail_fk" FOREIGN KEY ("aircraft_tail") REFERENCES "public"."aircraft"("tail") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seats" ADD CONSTRAINT "seats_flight_id_flights_id_fk" FOREIGN KEY ("flight_id") REFERENCES "public"."flights"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_flight_id_flights_id_fk" FOREIGN KEY ("flight_id") REFERENCES "public"."flights"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passengers" ADD CONSTRAINT "passengers_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_assignments" ADD CONSTRAINT "seat_assignments_flight_id_flights_id_fk" FOREIGN KEY ("flight_id") REFERENCES "public"."flights"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_assignments" ADD CONSTRAINT "seat_assignments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_assignments" ADD CONSTRAINT "seat_assignments_passenger_id_passengers_id_fk" FOREIGN KEY ("passenger_id") REFERENCES "public"."passengers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "flights_route_departure_idx" ON "flights" USING btree ("route_id","dep_at");--> statement-breakpoint
CREATE INDEX "bookings_user_idx" ON "bookings" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "bookings_status_idx" ON "bookings" USING btree ("status","pay_by");--> statement-breakpoint
CREATE INDEX "passengers_booking_idx" ON "passengers" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "payments_booking_idx" ON "payments" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "seat_assignments_booking_idx" ON "seat_assignments" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" USING btree ("entity","entity_id");