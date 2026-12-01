Feature: The avatar studio
  As a site builder
  I want to see an avatar, try its moves, add moves of my own and start new avatars
  So that the avatars of my site move the way I want before people meet them

  Scenario: The studio shows an avatar and plays the gestures that come with the module
    Given I am a logged in user with the "Webmaster" user
    When I go to "/admin/structure/avatar/studio"
    Then I should see "Gestures that come with the module"
     And I should see "Start a new avatar"
     And the studio stage should be ready within 40 seconds
    When I press "Wave"
    Then the studio stage should play "wave"
    When I press "Hat off"
    Then the studio stage should play "hatoff"

  Scenario: A move of my own is added, then played in the studio
    Given I am a logged in user with the "Webmaster" user
    When I go to "/admin/structure/avatar/moves/add"
     And I fill in "Name" with "Happy jump"
     And I wait 2 seconds
     And I fill in "What it is for" with "A happy jump for a birthday"
     And I press "Save"
    Then I should see "The move Happy jump was added."
    When I go to "/admin/structure/avatar/studio"
    Then the studio stage should be ready within 40 seconds
    When I press "Happy jump"
    Then the studio stage should play "happy_jump"

  Scenario: A new avatar starts like one that comes with the module
    Given I am a logged in user with the "Webmaster" user
    When I go to "/admin/structure/avatar/studio"
     And I click "Like Drop friend at school"
    Then the "Model" field should contain "drop_school"
     And the "Picture" field should contain "drop_school"
