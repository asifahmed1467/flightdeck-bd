CREATE TABLE "holidays" (
	"day" date PRIMARY KEY NOT NULL,
	"name_en" text NOT NULL,
	"name_bn" text NOT NULL,
	"surcharge_pct" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "holidays_surcharge_range" CHECK ("holidays"."surcharge_pct" >= 0 and "holidays"."surcharge_pct" <= 120)
);
