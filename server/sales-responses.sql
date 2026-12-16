-- Private responses use the existing Sales event metadata. An ambiguous outcome
-- must not count as a successful contact or trigger the no-answer closure rule.
ALTER TABLE rt_sales_followups
 DROP CONSTRAINT rt_sales_followups_outcome_check,
 ADD CONSTRAINT rt_sales_followups_outcome_check
 CHECK (outcome IN ('Contacted','No answer','Callback requested','Documents requested','Other'));
