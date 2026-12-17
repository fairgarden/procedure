-- Undoes 0001_positions.sql. Who sat where is gone with the table: another
-- service assigns people to positions now.
ALTER TABLE "procedure_people" DROP COLUMN "roles";
--> statement-breakpoint
CREATE TABLE "procedure_seats" (
	"tenant" text NOT NULL,
	"group_ref" text NOT NULL,
	"sub" text NOT NULL,
	"title" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_seats_tenant_group_ref_sub_pk" PRIMARY KEY("tenant","group_ref","sub")
);
--> statement-breakpoint
ALTER TABLE "procedure_seats" ADD CONSTRAINT "procedure_seats_person_fk" FOREIGN KEY ("tenant","sub") REFERENCES "procedure_people"("tenant","sub") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "procedure_seats_sub" ON "procedure_seats" USING btree ("tenant","sub");
