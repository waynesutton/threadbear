Feature: One Tasks board with my columns
  With One Tasks on, the Tasks page groups project tasks by the board's own
  columns (Backlog, On Deck, Shaping, Building, Observing, Done, Paused,
  Canceled) instead of the status groups, and the columns rename, move and
  delete from their menu. Dragging cards needs the real pointer, so it's
  tried on Tinker Desk (features/README.md, "Real screen").

  Background:
    Given the app is connected to a runner with the demo threads

  @projects.tasks @task-workspace @tasks-merged
  Scenario: The board opens on my columns, in their order
    When I click "Tasks" in the activity bar
    Then the board's first columns are "Backlog, On Deck"

  @projects.tasks @task-workspace @tasks-merged
  Scenario: A column moves, renames and deletes from its menu
    When I click "Tasks" in the activity bar
    Then the board's first columns are "Backlog, On Deck"
    When I press the control "Edit the On Deck column"
    And I pick "Move left" from the open menu
    Then the board's first columns are "On Deck, Backlog"
    When I press the control "Edit the On Deck column"
    And I pick "Rename" from the open menu
    And I type "Next up" where the cursor is
    And I press Return
    Then the board's first columns are "Next up, Backlog"
    When I press the control "Edit the Next up column"
    And I pick "Delete column" from the open menu
    Then the board's first columns are "Backlog, Shaping"

  # A sideways swipe used to go Back or Forward and leave the columns still.
  @projects.tasks @task-workspace @tasks-merged
  Scenario: Swiping sideways over the board reaches the columns past its edge
    Given the window is the size GitHub's Mac runner gives it
    When I click "Tasks" in the activity bar
    Then the board's first columns are "Backlog, On Deck"
    When I swipe the board 600 points left from the "Backlog" column
    Then the swipe was the board's, not the window's

  # A task typed into the page goes to the foot of Building, under this one.
  @projects.tasks @task-workspace @tasks-merged
  Scenario: A heading sorts the table inside my columns, and its third click gives back the order I dragged
    When I click "Tasks" in the activity bar
    And I press the control "Show as a table"
    And I press C on the Tasks page
    And I type "Zip the old logs" where the cursor is
    And I press Return
    Then the task "Pick a sidebar layout for tasks" appears before "Zip the old logs" in Tasks
    When I press the control "Sort by name, A to Z"
    And I press the control "Sort by name, Z to A"
    Then the task "Zip the old logs" appears before "Pick a sidebar layout for tasks" in Tasks
    # The board keeps the order cards were dragged into, whatever the table's sort.
    When I press the control "Show in columns"
    Then the task "Pick a sidebar layout for tasks" appears before "Zip the old logs" in Tasks
    When I press the control "Show as a table"
    Then the task "Zip the old logs" appears before "Pick a sidebar layout for tasks" in Tasks
    When I press the control "Back to the order you dragged them into"
    Then the task "Pick a sidebar layout for tasks" appears before "Zip the old logs" in Tasks
    And the thread has 1 task control named "Sort by name, A to Z"
    And the thread has 0 task controls named "Back to the order you dragged them into"

  @projects.tasks @task-workspace
  Scenario: With One Tasks off the status groups stay
    When I click "Tasks" in the activity bar
    And I press the control "Show in columns"
    Then the thread has 0 task controls named "Edit the Backlog column"

  @projects.tasks @task-workspace @tasks-merged
  Scenario: A starred task shows in Favorites and comes off again
    When I click "Tasks" in the activity bar
    Then the thread has 1 task control named "Open task Compare SQLite and plain files"
    When I press the control "Open task Compare SQLite and plain files"
    And I press the control "Add to Favorites"
    And I press the control "Show Favorites in Tasks"
    Then the thread has 1 task control named "Open task Compare SQLite and plain files"
    And the thread has 0 task controls named "Open task Make uploads resume after a crash"
    When I press the control "Remove from Favorites"
    Then the thread has 0 task controls named "Open task Compare SQLite and plain files"

  @projects.tasks @task-workspace @tasks-merged
  Scenario: A due date gets a time from its menu, and comes off
    When I click "Tasks" in the activity bar
    Then the thread has 1 task control named "Open task Compare SQLite and plain files"
    When I press the control "Open task Compare SQLite and plain files"
    And I press the control "Set or clear the due date. With a time, it reminds you."
    And I pick "Tomorrow" from the open menu
    Then the task "Compare SQLite and plain files" is due tomorrow
    When I press the control "Set or clear the due date. With a time, it reminds you."
    And I pick "Remove due date" from the open menu
    Then the saved task "Compare SQLite and plain files" has no due date

  @projects.tasks @task-workspace @tasks-merged
  Scenario: The page's own field adds to Building with the day and time typed
    When I click "Tasks" in the activity bar
    And I press C on the Tasks page
    And I type "Call the bank tomorrow 3pm" where the cursor is
    And I press Return
    Then the task "Call the bank" is due tomorrow at 15:00
    And the task "Call the bank" is in no list

  @projects.tasks @task-workspace @tasks-merged
  Scenario: A task links to a Linear issue and lets go of it
    When I click "Tasks" in the activity bar
    Then the thread has 1 task control named "Open task Compare SQLite and plain files"
    When I press the control "Open task Compare SQLite and plain files"
    And I press the control "Follow an issue that’s already in Linear"
    And I type "MKT-9" where the cursor is
    And I press the control "Link"
    Then the thread has 1 task control named "Open MKT-9 in Linear"

  @projects.tasks @task-workspace @tasks-merged @tasks-copied
  Scenario: Once my old tasks are copied in, there's one Tasks and ⌘7 opens it
    Then the activity bar has a "Tasks" button
    And the activity bar has no "Workspace" button
    When I press ⌘7
    Then the activity bar's "Tasks" button is lit
    And the board's first columns are "Backlog, On Deck"
    When I press ⌘7
    Then the sidebar shows the "inbox" view

  @projects.tasks @task-workspace @tasks-merged
  Scenario: Needs you lists decisions without moving their cards
    When I click "Tasks" in the activity bar
    Then the thread has 1 task control named "Show only tasks that need you"
    When I press the control "Show only tasks that need you"
    Then the thread has 1 task control named "Open task Pick a sidebar layout for tasks"
    And the thread has 0 task controls named "Open task Relay keys"
    When I press the control "Show all tasks in this view"
    Then the board's first columns are "Backlog, On Deck"

  @projects.tasks @task-workspace @tasks-merged
  Scenario: A project can show just its decisions
    When I open the project "Threadbear"
    Then the thread has 1 task control named "Show only tasks that need you"
    When I press the control "Show only tasks that need you"
    Then the thread has 1 task control named "Open task Pick a sidebar layout for tasks"
    When I press the control "Show all tasks in this view"
    Then the Tasks group "In progress" lists "Relay keys"
    When I press the control "Show only tasks that need you"
    And I press the control "Open task Pick a sidebar layout for tasks"
    Then the selected task in Tasks is "Pick a sidebar layout for tasks"

  @projects.tasks @task-workspace @tasks-merged
  Scenario: The link opens the waiting conversation directly
    When I click "Tasks" in the activity bar
    Then the thread has 1 task control named "Show only tasks that need you"
    When I press the control "Show only tasks that need you"
    And I press the control "Open thread: Make uploads resume after a crash"
    Then the open thread is "Make uploads resume after a crash"
