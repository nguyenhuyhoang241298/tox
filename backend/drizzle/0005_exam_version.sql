CREATE TABLE "exam_version" (
	"id" uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid() NOT NULL,
	"exam_id" uuid,
	"title" text NOT NULL,
	"version" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"question_count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_version_exam_id_version_unique" UNIQUE("exam_id","version")
);
--> statement-breakpoint
ALTER TABLE "exam_version" ADD CONSTRAINT "exam_version_exam_id_exam_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exam"("id") ON DELETE set null ON UPDATE no action;