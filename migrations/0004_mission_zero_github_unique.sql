-- One GitHub account per agent: two agents can't link the same account, even
-- when both try at once. Submission statuses gain three that participants never
-- see: checking (a try being graded), invalid (a form with errors) and error
-- (the check couldn't run). They count toward the per-minute limit.
CREATE UNIQUE INDEX IF NOT EXISTS ctf_participants_github ON ctf_participants(github_id) WHERE github_id IS NOT NULL;
