CREATE TABLE "attempt" (
	"id" uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"exam_id" uuid,
	"exam_version_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"section" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"section_started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deadline_at" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone,
	"submit_reason" text,
	"listening_correct" integer,
	"reading_correct" integer,
	"listening_score" integer,
	"reading_score" integer,
	"total_score" integer,
	"score_table_version" integer,
	CONSTRAINT "attempt_mode_check" CHECK ("attempt"."mode" in ('full', 'reading')),
	CONSTRAINT "attempt_status_check" CHECK ("attempt"."status" in ('in_progress', 'submitted')),
	CONSTRAINT "attempt_section_check" CHECK ("attempt"."section" in ('listening', 'reading')),
	CONSTRAINT "attempt_submit_reason_check" CHECK ("attempt"."submit_reason" is null or "attempt"."submit_reason" in ('user', 'timeout'))
);
--> statement-breakpoint
CREATE TABLE "attempt_answer" (
	"attempt_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"choice" text,
	"is_marked" boolean DEFAULT false NOT NULL,
	"change_count" integer DEFAULT 0 NOT NULL,
	"time_spent_ms" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attempt_answer_attempt_id_question_id_pk" PRIMARY KEY("attempt_id","question_id"),
	CONSTRAINT "attempt_answer_choice_check" CHECK ("attempt_answer"."choice" is null or "attempt_answer"."choice" in ('A', 'B', 'C', 'D'))
);
--> statement-breakpoint
ALTER TABLE "attempt" ADD CONSTRAINT "attempt_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt" ADD CONSTRAINT "attempt_exam_id_exam_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exam"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt" ADD CONSTRAINT "attempt_exam_version_id_exam_version_id_fk" FOREIGN KEY ("exam_version_id") REFERENCES "public"."exam_version"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_answer" ADD CONSTRAINT "attempt_answer_attempt_id_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."attempt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attempt_one_in_progress_idx" ON "attempt" USING btree ("user_id","exam_id") WHERE "attempt"."status" = 'in_progress';--> statement-breakpoint
CREATE INDEX "attempt_user_id_idx" ON "attempt" USING btree ("user_id");