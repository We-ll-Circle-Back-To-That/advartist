# Sprint 3 plan 

**Dates:** Thu 10 Dec to Wed 11 Jan 2027 **Trello board:** https://trello.com/w/wellcirclebacktoit/home **Plan owner:** Megan (project lead, runs the sprint) 

## Goal 

Get a person able to sign up, confirm their email and log in on the backend, with the first signup and login screens designed (and built if we can), and make sure the security basics are in place. Then get ready for the interim submission on Mon 11 Jan 2027 at 15:00. 

## Where we are going in 

- Done: backend skeleton, Docker environment, database design, branch protection and CI, first wireframes and sign-up form designs. 

- In review or finishing: database connection and health check, registration API, style guide. 

- Carrying over: login and sessions, frontend decisions and research, risk register refresh. 

## Who does what 

Sizes: S is about half a day, M about a day or two, L is most of the sprint. Sam (backend and database) 

|**Task**|**Size**|**Due**|
|---|---|---|
|Finish and merge the database|M|Fri 11|
|connection and the registration<br>API||Dec|
|Write the API guide (docs/api.md)|S|Mon 14|
|for sign-up and login so the<br>frontend can start||Dec|
|Login and sessions, including|L|Fri 18|
|logout and "who am I", login limits<br>and tests||Dec|
|Load a city list (places) into the|M|Mon 21|
|database||Dec|
|Fix review comments from the|S|ongoing|



### **Task** 

### **Size Due** 

security review 

Stretch: password reset, artist M stretch profile API, choose a database migration tool 

Megan (project lead, security, sprint organiser) 

|**Task**|**Size**|**Due**|
|---|---|---|
|Run sprint 3 planning and set<br>up the Trello cards|S|Thu 10 Dec|
|Book the next client meeting<br>and send a summary of the 9<br>Dec decisions|S|Fri 11 Dec|
|Security checklist for sign-up<br>and login (passwords, tokens,<br>sessions, limits, error<br>messages, secrets)|M|Mon 14 Dec|
|Security review of the|M|Fri 11 Dec|
|registration and login pull<br>requests||and Fri 18<br>Dec|
|Turn on dependency alerts and<br>secret scanning, add a security<br>policy file, check npm audit|S|Wed 16<br>Dec|
|Interim submission plan: who<br>writes which section, evidence<br>checklist, CPD and AI log<br>tracker|M|Wed 16<br>Dec|
|Decide how verification emails|S|Fri 18 Dec|



|**Task**<br>**Size**|**Due**|
|---|---|
|will be sent (options, cost,<br>privacy)||
|Risk register and project vision<br>refresh<br>S<br>Fri|18 Dec|
|Minutes, Trello upkeep, sprint<br>review and report evidence<br>within 24 hours<br>S<br>on|going|
|Willow (UI/UX lead)||
|**Task**<br>**Size**|**Due**|
|Finish the style guide v1 and<br>S|Fri 11|
|design tokens|Dec|
|Update designs using feedback<br>M|Tue 15|
|from the client layout meeting|Dec|
|High-fidelity sign-up, email<br>i<br>L|Fri 18|
|confirmation and login screens,<br>including error states|Dec|
|Accessibility check on the designs<br>S|Tue 22|
|(contrast, labels, keyboard use)|Dec|
|Stretch: low-fidelity artist search<br>and profile screens<br>M|stretch|
|Frontend (Alice, to be confirmed at plann|i  ing)|
|**Task**<br>**Size**|**Due**|
|Frontend approach decision<br>S|Fri 11<br>Dec|



### **Task** 

### **Size Due** 

|Schema and tag list review|S|Mon 14<br>Dec|
|---|---|---|
|Research summary: what similar|M|Fri 18|
|platforms do well||Dec|
|Stretch: build the sign-up and email|L|Wed 23|
|confirmation pages against the API||Dec|
|guide|||



### Everyone 

- Sprint review and retrospective, with the sprint review report and evidence uploaded within 24 hours. 

- Work on a branch, open a pull request, and get one approval from someone else before merging. 

- Interim submission writing: Mon 4 Jan to Fri 8 Jan, team check on Fri 8 Jan, submit Mon 11 Jan by 15:00. 

## Key dates 

|**Date**|**What**|
|---|---|
|Thu 10 Dec|Sprint 3 planning|
|Wed 16 Dec|Mid-sprint check|
|Fri 18 Dec|Login and designs due|
|Wed 23 Dec|Sprint review (date to be<br>confirmed)|
|Around<br>Christmas|Light work only, no deadlines<br>unless agreed|
|Fri 8 Jan|Interim drafts checked as a team|



### **Date** 

### **What** 

### Mon 11 Jan, Interim submission 

15:00 

## If we fall behind 

- If frontend work cannot start by Wed 16 Dec, the page build moves to sprint 4. The API is tested with scripted requests instead. 

- If login runs late, password reset and the artist profile API move to sprint 4. 

   - Anything unfinished carries over, and we re-plan it at the retrospective. 

- 

## Not in this sprint 

Messaging, payments and subscriptions, search, admin tools, organiser approval and deployment. 

## Risks 

- Login depends on the registration API being merged first. 

   - The frontend build depends on the API guide and the final designs. 

- 

- Backend work is concentrated on one person, so security reviews should be done promptly. 

- Christmas availability is uncertain, so dates after 18 Dec may move. 

- Interim submission is close to the end of the break, so drafting starts early. 

## How we work 

- One Trello card per task, with an owner and a due date. 

- Short check-ins in the team chat, with a mid-sprint check on Wed 16 Dec. 

- Pull requests need one approval from someone else, and CI must pass. 

