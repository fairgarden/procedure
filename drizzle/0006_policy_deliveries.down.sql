-- Undoes 0006_policy_deliveries.sql. What each service was last told of the
-- policy is forgotten, and each is told again. So are the documents of the
-- organizations this one follows that came from their own services, and which
-- of them was settled on here: theirs are the copies the site was built with.
DROP TABLE "procedure_parent_documents";
--> statement-breakpoint
DROP TABLE "procedure_policy_deliveries";
