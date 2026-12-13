Feature: Settings
  As someone who wants Threadbear set up my way
  I want the runner's settings in one window, each saying what it's for
  So I can change the few that matter here, and ask an agent for the rest

  Background:
    Given the app is connected to a runner with the demo threads

  @settings.window
  Scenario: Settings stays inside the main window and Back restores the thread
    When I open the thread "Make uploads resume after a crash"
    And I type "Keep this draft" in the composer
    And I open Settings
    Then Settings is inside the main window
    When I open Settings on "keyboard"
    Then Settings is inside the main window
    When I leave the Settings page
    Then Settings is closed and thread "demo_upload_resume" is still open
    And the composer says "Keep this draft"

  @settings.window
  Scenario: Escape leaves Settings without closing the main window
    When I open the thread "Make uploads resume after a crash"
    And I open Settings
    And I press Escape
    Then Settings is closed and thread "demo_upload_resume" is still open

  @settings.window @settings.keyboard
  Scenario: Escape cancels recording before leaving Settings
    When I open Settings on "keyboard"
    And I click the key for "archive" in Settings
    And I press the keys "escape" in Settings
    Then Settings isn't listening for a key
    And Settings shows "keyboard"

  @settings.general
  Scenario: A failed Instructions save survives leaving Settings
    When I open Settings on "instructions"
    And the next Instructions save will fail
    And I replace Instructions with "Keep this instruction" and immediately leave Settings
    Then the Instructions save failure is shown in the main window
    And an automatic update waits for the Instructions edit
    When I open Settings on "instructions"
    Then Instructions still says "Keep this instruction"
    And the Instructions edit is saved after retrying

  @settings.window
  Scenario: Settings opens on General, and another section can be picked
    When I open Settings
    Then Settings shows "general"
    When I open Settings on "models"
    Then Settings shows "models"

  # Windows and Linux have no menu bar, so About Threadbear sits at the foot
  # of Settings' sections there. macOS keeps it in the app menu (menus.feature).
  @settings.window @mac-pending
  Scenario: Settings opens About Threadbear where there's no menu bar
    When I open Settings
    And I press "About Threadbear" in Settings
    Then the About window opens

  # A scripted Swift app's arrow keys go only to a text box (`arrow`), so the
  # list's arrows are checked on the GPUI app.
  @settings.window
  Scenario: Up and down move through Settings' sections
    When I open Settings
    And I press the down arrow in Settings
    Then Settings shows "appearance"
    When I press the down arrow in Settings
    Then Settings shows "notifications"
    When I press the up arrow in Settings
    Then Settings shows "appearance"

  @settings.window
  Scenario: Searching Settings finds sections across tabs and jumps straight to them
    When I open Settings
    And I search Settings for "quiet"
    Then Settings search lists "Quiet inbox"
    When I press "Open Notifications settings" in Settings
    Then Settings shows "notifications"
    And Settings search is empty

  # The Swift app's Settings is an AppKit form: a scripted click on one of its
  # controls starts a tracking loop that waits for a real mouse-up, so the
  # command never answers. Those scenarios are driven on the GPUI app only.
  @settings.general
  Scenario: Turning off Keep the Mac awake changes the runner's setting
    When I open Settings
    Then Settings says the Mac is kept awake
    When I press "Stop your Mac sleeping on its own while a thread is working" in Settings
    Then Settings says the Mac isn't kept awake

  # Threads ask before a Print the message didn't ask for (Wayne, 11 Nov).
  @settings.general
  Scenario: Turning on Only make Prints when I ask changes the runner's setting
    When I open Settings
    Then Settings says Prints are made without asking
    When I press "Have threads ask before making a Print you didn't ask for" in Settings
    Then Settings says Prints are only made when I ask

  # The Swift app is frozen, so it never gets this switch (AGENTS.md).
  @settings.general
  Scenario: Turning on full sync changes the runner's setting
    When I open Settings on "devices"
    Then Settings says full sync is off
    When I press "Send tool output and diffs to your Convex deployment" in Settings
    Then Settings says full sync is on

  @settings.general
  Scenario: Turning on Quiet inbox changes the runner's setting
    When I open Settings on "notifications"
    Then Settings says Quiet inbox is off
    When I press "Archive finished threads of yours when a model judges you didn't need to see the reply" in Settings
    Then Settings says Quiet inbox is on

  # A pull request a thread opens has its auto-fix wand on from the start
  # (Settings.prAutoFix, on unless turned off; Mike, 10 Dec 2026).
  @settings.general
  Scenario: Turning off fixing pull requests a thread opens changes the runner's setting
    When I open Settings on "code-review"
    Then Settings says pull requests a thread opens are fixed
    When I press "Turn on the auto-fix wand for each pull request a thread opens" in Settings
    Then Settings says pull requests a thread opens aren't fixed

  # Which repos that's in: the gh login's own, plus the ones named here, less
  # the ones named in Never (Settings.prAutoFixAlso and prAutoFixNever;
  # Mike, 11 Dec 2026, after it turned itself on for a work repo's PR).
  @settings.general
  Scenario: Naming repos sets where pull requests a thread opens are fixed
    When I open Settings on "code-review"
    Then Settings says pull requests are also fixed in ""
    When I type "acme, me/tools acme" as the repos pull requests are also fixed in
    Then Settings says pull requests are also fixed in "acme | me/tools"
    When I type "acme/secret" as the repos pull requests are never fixed in
    Then Settings says pull requests are never fixed in "acme/secret"
    And Settings says pull requests are also fixed in "acme | me/tools"

  # An email reaching a thread nobody is watching holds it on Auto
  # (Settings.outsideHold, on unless turned off; only Mike can change it,
  # never a thread's key; Mike, 11 Dec 2026).
  @settings.general
  Scenario: Turning off holding a thread after an email changes the runner's setting
    When I open Settings on "general"
    Then Settings says a thread is held after an email
    When I press "Put a thread on Auto after an email reaches it, until you write there" in Settings
    Then Settings says a thread isn't held after an email

  @settings.models
  Scenario: A private folder can be taken off
    When I open Settings on "models"
    Then Settings lists the private folder "~/dev/clients/acme"
    When I press "Stop keeping this folder private" in Settings
    Then Settings lists no private folders

  @settings.general
  Scenario: A reviewer can be taken off the list of who reviews code
    When I open Settings on "code-review"
    Then Settings lists the reviewers "codex, claude"
    When I press "Take Codex off the list" in Settings
    Then Settings lists the reviewers "claude"

  # Add Reviewer opens the model picker every model choice opens (6 Dec 2026).
  @settings.general
  Scenario: A reviewer is added by picking its model
    When I open Settings on "code-review"
    Then Settings lists the reviewers "codex, claude"
    When I pick "Opus 5.5" from Add Reviewer in Settings
    Then Settings lists the reviewers "codex, claude, claude"

  # Appearance's accent and spacing (Mike picked them, 17 Nov). The Swift app
  # is frozen, so it never gets them (AGENTS.md).
  @settings.general
  Scenario: Picking an accent and Compact spacing changes how Threadbear looks
    When I open Settings on "appearance"
    Then Settings says the accent is "system"
    When I press "Use Plum as the accent" in Settings
    Then Settings says the accent is "plum"
    When I press "Rows and turns closer together" in Settings
    Then Settings says the spacing is compact

  # Appearance's New thread box (Wayne, 26 Nov): Bottom holds the page's
  # stack near the bottom of the window, so the box grows upwards.
  @settings.general
  Scenario: The new-thread box can sit near the bottom of the window
    When I start a new thread
    Then the new-thread box is at the "middle"
    When I open Settings on "appearance"
    And I press "The new-thread box sits near the bottom" in Settings
    Then the new-thread box is at the "bottom"
    When I press "The new-thread box sits in the middle" in Settings
    Then the new-thread box is at the "middle"

  @settings.general
  Scenario: Searching General settings brings matching toggles to the top
    When I open Settings
    And I search General settings for "clearer"
    Then Settings says the experiment "clearerCompletion" is off
    When I press "Try Clearer completion" in Settings without resizing
    Then Settings says the experiment "clearerCompletion" is on

  @settings.general
  Scenario: Picking a custom accent hex remembers it across preset switches and warns when low contrast
    When I open Settings on "appearance"
    And I press "Always dark, whatever the system is set to" in Settings
    And I set the custom accent hex to "#E8006A"
    Then Settings says the accent is "custom"
    And Settings says the custom accent is "#e8006a"
    And Settings says there is no accent contrast warning
    When I set the custom accent hex to "not-a-hex"
    Then Settings says the custom accent is "#e8006a"
    When I press "Use Plum as the accent" in Settings
    Then Settings says the accent is "plum"
    And Settings says the custom accent is "#e8006a"
    When I set the custom accent hex to "#111111"
    Then Settings says there is an accent contrast warning

  @settings.general
  Scenario: Picking a background preset or custom hex applies to that look and refuses unreadable colours
    When I open Settings on "appearance"
    And I press "Always dark, whatever the system is set to" in Settings
    And I press "Use Pure black as the background" in Settings
    Then Settings says the dark background is "#000000"
    And Settings says the window background is "#000000"
    When I set the custom background hex to "#ffffff"
    Then Settings says the dark background is "#000000"
    And Settings says there is a background contrast warning
    When I set the custom background hex to "#120c18"
    Then Settings says the dark background is "#120c18"
    And Settings says the window background is "#120c18"
    And Settings says there is no background contrast warning
    When I press "Always light, whatever the system is set to" in Settings
    And I press "Use Paper as the background" in Settings
    Then Settings says the light background is "#faf6ee"
    And Settings says the window background is "#faf6ee"
    When I press "Always dark, whatever the system is set to" in Settings
    Then Settings says the window background is "#120c18"
