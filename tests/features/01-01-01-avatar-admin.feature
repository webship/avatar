Feature: Site builders manage avatars
  As a site builder
  I want to list, add and change avatars
  So that a site has the characters it needs

  Background:
    Given I am a logged in user with the "Webmaster" user

  Scenario: The Druplicon comes with the module
    When I go to "/admin/structure/avatar"
    Then I should see "Druplicon"
     And I should see "Scripted answers"
     And I should see "speaks"

  Scenario: Add an avatar that answers what it was taught
    When I go to "/admin/structure/avatar/add"
     And I fill in "Name" with "Opening hours guide"
     And I wait for the text "opening_hours_guide" to appear
     And I fill in "Greeting" with "Hello, ask me when we are open."
     And I fill in "Answers" with "opening hours, open | We are open from nine to five."
     And I press "Save"
    Then I should see "The avatar Opening hours guide is added."
    When I go to "/avatar/opening_hours_guide"
    Then I should see "Hello, ask me when we are open."
    When I fill in "Message to Opening hours guide" with "When are you open?"
     And I press "Send"
    Then the avatar "opening_hours_guide" should say "We are open from nine to five."
