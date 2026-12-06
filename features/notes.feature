Feature: Notes
  As someone who keeps ideas and to-dos beside their threads
  I want my own notes in the bar on the left, encrypted on this Mac
  So I can jot things down without them going to an agent or the runner

  Background:
    Given the app is connected to a runner with the demo threads

  # The Swift app's script can't drive its Notes page yet.
  @notes.page
  Scenario: Notes opens over the thread and Esc puts the thread back
    When I open the thread "Make uploads resume after a crash"
    And I press ⌘6
    Then Notes is open
    And thread "demo_upload_resume" is still selected under Notes
    When I press Escape on Notes
    Then Notes is closed
    And thread "demo_upload_resume" is still selected under Notes

  @notes.page
  Scenario: New notes get the next free name and keep what's typed
    When I open Notes
    And I start a new note
    Then the open note is called "Untitled note"
    When I type "Buy milk" in the note
    And I start a new note
    Then the open note is called "Untitled note 2"
    When I rename the open note to "Groceries"
    Then the notes listed are "Groceries, Untitled note"
    When I close Notes with its X
    And I open Notes
    And I pick the note "Untitled note"
    Then the note says "Buy milk"

  @notes.page
  Scenario: Return carries a task list on and a click ticks its box
    When I open Notes
    And I start a new note
    And I type "- [ ] milk" in the note
    And I press Return in the note
    And I type "eggs" in the note
    Then the note says "- [ ] milk\n- [ ] eggs"
    When I click the box on line 1 of the note
    Then the note says "- [x] milk\n- [ ] eggs"
    When I press Return in the note
    And I press Return in the note
    Then the note says "- [x] milk\n- [ ] eggs\n"

  @notes.page
  Scenario: Deleting a note asks first
    When I open Notes
    And I start a new note
    And I choose Delete Note from the note's menu
    Then Notes asks "Delete “Untitled note”?"
    When I confirm the delete
    Then the notes listed are ""

  @notes.page @settings.general
  Scenario: Show Notes off hides the button and closes the page
    When I open Notes
    And I start a new note
    And I turn Show Notes off in Settings
    Then the bar has no Notes button
    # Opening Settings already closed Notes, so ⌘6 is what's tried here.
    When I leave the Settings page
    And I press ⌘6
    Then Notes is closed
    When I turn Show Notes on in Settings
    And I open Notes
    Then the notes listed are "Untitled note"

  # Notes read like a doc (Wayne, 17 Nov): the app's own type or a monospace font, on
  # a reading line, with − and + for the size, kept for next time.
  @notes.page
  Scenario: The note's text size and type can be changed
    When I open Notes
    And I start a new note
    Then the note's text is 15 points in "Sans"
    When I press the note's "+" button 2 times
    And I set the note in "Mono"
    Then the note's text is 17 points in "Mono"
    When I press the note's "-" button 9 times
    Then the note's text is 12 points in "Mono"
    When I press ⌘6
    And I open Notes
    Then the note's text is 12 points in "Mono"
    When I set the note in "Sans"
    Then the note's text is 12 points in "Sans"

  @notes.page
  Scenario: Clicking a link in a note opens it
    When I open Notes
    And I start a new note
    And I type "see https://www.paneloui.com/components/dashboard-pages-13 and [docs](https://example.com/docs)" in the note
    And I click "dashboard-pages-13" in the note
    Then "https://www.paneloui.com/components/dashboard-pages-13" was opened through the app
    When I click "[docs]" in the note
    Then "https://example.com/docs" was opened through the app

  # Notes opens as its own draggable dock tab in the main panel by default.
  # Moved or dragged into the side panel, it stays beside threads across
  # switches and relaunches. Closing Notes from the main panel returns to the
  # thread view rather than a previous section or tab.
  @notes.side
  Scenario: Notes opens as a draggable dock tab in the main panel and can move to the side panel
    When I open Notes
    Then Notes covers the main panel
    When I start a new note
    And I type "Remember to ship" in the note
    And I move Notes to the side panel
    Then Notes is a panel beside the thread
    And the note says "Remember to ship"
    When I open the thread "Make uploads resume after a crash"
    Then Notes is a panel beside the thread
    And the note says "Remember to ship"
    When the app is quit and opened again
    Then Notes is a panel beside the thread
    And the note says "Remember to ship"
    When I move Notes back to the main panel
    Then Notes covers the main panel
    And the note says "Remember to ship"

  @notes.side
  Scenario: Closing the Notes side panel keeps the thread and Highlights open
    When I open the thread "Make uploads resume after a crash"
    Then the pane shows Highlights
    When I open Notes
    And I move Notes to the side panel
    Then Notes is a panel beside the thread
    When I close the Notes dock panel
    Then Notes is closed in the side panel
    And the pane shows Highlights
    And the main thread panel is showing
    And thread "demo_upload_resume" is still selected under Notes
    When I open Notes
    Then Notes is a panel beside the thread

  @notes.side
  Scenario: Closing Notes in the main panel returns to the thread view, not a previous section or tab
    When I open the thread "Make uploads resume after a crash"
    And I click "Scheduled" in the activity bar
    Then the sidebar shows the "scheduled" view
    When I open Notes
    Then Notes covers the main panel
    When I close Notes with its X
    Then Notes is closed in the main panel
    And the sidebar shows the "inbox" view
    And the main thread panel is showing
    And thread "demo_upload_resume" is still selected under Notes
    When I open a new tab in the main panel
    And I open Notes
    Then Notes covers the main panel
    When I close the Notes dock panel
    Then Notes is closed in the main panel
    And the main thread panel is showing
    And thread "demo_upload_resume" is still selected under Notes
