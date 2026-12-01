Feature: The avatars that come with the module
  As a site builder
  I want a ready avatar besides the Druplicon: the Pink Druplicon
  So that a site can start with a character that fits it

  Scenario Outline: Each avatar greets, is drawn and answers what it was taught
    Given I am a logged in user with the "Avatar talker" user
    When I go to "/avatar/<id>"
    Then I should see "<greeting>"
     And the avatar "<id>" should be drawn within 40 seconds
    When I fill in "Message to <name>" with "Who are you?"
     And I press "Send"
    Then the avatar "<id>" should say "<answer>"

    Examples:
      | id        | name           | greeting                        | answer                 |
      | drop_pink | Pink Druplicon | Hello! I am the Pink Druplicon. | I am the Pink Druplicon |
