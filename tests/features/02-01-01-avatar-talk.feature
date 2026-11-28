Feature: People talk to an avatar
  As a visitor with the "Talk to avatars" permission
  I want to talk to an avatar and see it answer
  So that I get help in a friendly way

  Scenario: The avatar greets, is drawn, and answers what it was taught
    Given I am a logged in user with the "Avatar talker" user
    When I go to "/avatar/druplicon"
    Then I should see "Hello! I am Druplicon, the Drupal drop."
     And the avatar "druplicon" should be drawn within 40 seconds
    When I fill in "Message to Druplicon" with "What is Drupal?"
     And I press "Send"
    Then the avatar "druplicon" should say "made by a worldwide community"

  Scenario: It says so when it does not know
    Given I am a logged in user with the "Avatar talker" user
    When I go to "/avatar/druplicon"
     And I fill in "Message to Druplicon" with "Tell me about quantum gravity"
     And I press "Send"
    Then the avatar "druplicon" should say "I do not know that one yet."

  Scenario: Without the permission there is no avatar to talk to
    Given I am a logged in user with the "Authenticated user" user
    When I go to "/avatar/druplicon"
    Then I should not see "Hello! I am Druplicon, the Drupal drop."
     And I should not see "Message to Druplicon"
