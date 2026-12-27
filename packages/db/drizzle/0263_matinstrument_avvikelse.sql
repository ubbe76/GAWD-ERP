-- Mätinstrument: how much the instrument may be off (± in its own unit) and
-- how much it was off at each calibration. Existing rows have none.
ALTER TABLE "instrument_calibrations" ADD COLUMN "deviation" numeric(12, 6);--> statement-breakpoint
ALTER TABLE "measuring_instruments" ADD COLUMN "permitted_deviation" numeric(12, 6);--> statement-breakpoint
ALTER TABLE "measuring_instruments" ADD COLUMN "deviation_unit" varchar(20);--> statement-breakpoint
ALTER TABLE "measuring_instruments" ADD CONSTRAINT "measuring_instruments_permitted_deviation" CHECK ("measuring_instruments"."permitted_deviation" > 0);