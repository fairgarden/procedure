-- Undoes 0008_proofs.sql. The keys stay, and nothing shows any more that one
-- came after another, or that anybody has seen another organization's: what is
-- signed from now on is by a key that nobody has seen before. What was signed
-- already carries its own part of the chain. The files that came back signed on
-- paper stay in the store, with nothing here to say which is whose.
DROP TABLE "procedure_signed_papers";
--> statement-breakpoint
DROP TABLE "procedure_confirmed_keys";
--> statement-breakpoint
DROP TABLE "procedure_key_links";
