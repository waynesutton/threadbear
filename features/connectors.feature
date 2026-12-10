Feature: The Connectors panel
  As someone whose agents use services through my Connectors gateway
  I want to see which services are signed in, and sign one back in from there
  So an agent never stalls on a service I didn't know had signed out

  Background:
    Given the app is connected to a runner with the demo threads

  @connectors.panel
  Scenario: Each service says whether it's signed in, and a signed-out one has Connect
    When I open the Connectors panel
    Then the Connectors panel's heading is "mac-mini"
    And the Connectors panel lists "Notion: Signed in"
    And the Connectors panel lists "Sentry: Signed out [Connect]"
    And the Connectors panel lists "  The sign-in expired."

  # What Set up makes runs on this Mac: "This Mac", not "127" (Wayne, 8 Nov).
  @connectors.panel
  Scenario: A gateway on this Mac is called This Mac
    When I open the Connectors panel
    And the gateway moves to this Mac
    Then the Connectors panel's heading is "This Mac"

  @connectors.panel
  Scenario: It says when the gateway can't be reached, and catches up once it's back
    When I open the Connectors panel
    And the gateway can't be reached
    Then the Connectors panel lists "Can't reach mac-mini: timed out."
    When every service on the gateway is signed in
    Then the Connectors panel lists "Sentry: Signed in"
    And the Connectors panel doesn't list "Can't reach mac-mini: timed out."

  @connectors.panel
  Scenario: A new agent key is copied through its form and can be revoked
    When I open the Connectors panel
    And I press "Let Grok Bot, Notion" in the Connectors panel
    And I press "Make a key for Grok Bot" in the Connectors panel
    Then the Connectors panel lists "Header value: Bearer tba_•••••••• [Copy]"
    And the Connectors panel never displays the new secret
    When I press "End this key" in the Connectors panel
    Then the Connectors panel doesn't list "Grok Bot: Read only, reads threads it started"
    And the Connectors panel doesn't list "Header value: Bearer tba_•••••••• [Copy]"

  @connectors.panel
  Scenario: Closing the panel puts the one-time key away
    When I open the Connectors panel
    And I press "Let Grok Bot, Notion" in the Connectors panel
    And I press "Make a key for Grok Bot" in the Connectors panel
    Then the Connectors panel lists "Header value: Bearer tba_•••••••• [Copy]"
    When I close and reopen the Connectors panel
    Then the Connectors panel doesn't list "Header value: Bearer tba_•••••••• [Copy]"
    And the Connectors panel lists "Grok Bot: Read only, reads threads it started"

  @connectors.panel
  Scenario: Slack explains why it cannot take a key
    When I open the Connectors panel
    And I press "Let Grok Bot, Notion" in the Connectors panel
    And I press "Connect Slack to Threadbear" in the Connectors panel
    Then the Connectors panel doesn't list "Make key"
    And the Connectors panel lists "Slackbot only connects to servers that sign in with OAuth or with Slack's own sign-in, through a Slack app. It can't take a key, so Threadbear can't connect to it yet."

  # The Swift driver cannot inspect the new agent rows in its panel dump.
  @connectors.panel
  Scenario: A failed outside-agent refresh keeps the last list without an error banner
    When I open the Connectors panel
    And I press "Let Grok Bot, Notion" in the Connectors panel
    And I press "Make a key for Grok Bot" in the Connectors panel
    Then the Connectors panel lists "Grok Bot: Read only, reads threads it started"
    When I press "Put the key away" in the Connectors panel
    And the outside-agent list temporarily fails
    And I close and reopen the Connectors panel
    And I press "Check the gateway again now" in the Connectors panel
    Then the app's log says "agents.list failed: Outside agents temporarily unavailable"
    And the outside-agent refresh leaves no error banner
    And the Connectors panel lists "Grok Bot: Read only, reads threads it started"
