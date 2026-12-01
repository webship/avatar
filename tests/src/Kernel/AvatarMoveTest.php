<?php

declare(strict_types=1);

namespace Drupal\Tests\avatar\Kernel;

use Drupal\avatar\AvatarReply;
use Drupal\avatar\Entity\AvatarMove;
use Drupal\KernelTests\KernelTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Moves of the site's own: keyframes cleaned, given to the stage and replies.
 */
#[Group('avatar')]
#[RunTestsInSeparateProcesses]
class AvatarMoveTest extends KernelTestBase {

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    'system',
    'user',
    'node',
    'field',
    'text',
    'options',
    'datetime',
    'filter',
    'avatar',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('avatar_memory');
    $this->installConfig(['system', 'filter', 'avatar']);
  }

  /**
   * Keyframes keep only what the stage knows, in range and in order.
   */
  public function testCleanKeyframes(): void {
    $clean = AvatarMove::cleanKeyframes([
      [
        'at' => 0.8,
        'bones' => ['head' => [0.2, 9, -9]],
        'face' => ['happy' => 3, 'evil' => 1],
        'hands' => ['left' => 'peace', 'right' => 'claw'],
      ],
      ['at' => 0.2, 'bones' => ['tail' => [1, 1, 1], 'leftUpperArm' => [0, 0]]],
      ['bones' => ['head' => [1, 1, 1]]],
      'not a keyframe',
    ]);
    $this->assertCount(2, $clean);
    $this->assertSame(0.2, $clean[0]['at']);
    $this->assertSame(['leftUpperArm' => [0.0, 0.0, 0.0]], $clean[0]['bones']);
    $this->assertSame([0.2, 2.5, -2.5], $clean[1]['bones']['head']);
    $this->assertSame(['happy' => 1.0], $clean[1]['face']);
    $this->assertSame(['left' => 'peace'], $clean[1]['hands']);
  }

  /**
   * A saved move reaches the stage settings, and a reply may name it.
   */
  public function testMoveOnTheStageAndInReplies(): void {
    $move = AvatarMove::create([
      'id' => 'happy_jump',
      'label' => 'Happy jump',
      'description' => 'For a birthday.',
      'duration' => 30,
      'keyframes' => [['at' => 0.5, 'bones' => ['spine' => [-0.1, 0, 0]], 'face' => ['happy' => 1]]],
    ]);
    $move->save();
    $move = AvatarMove::load('happy_jump');
    $this->assertSame(10.0, $move->getDuration());
    $this->assertSame('avatar.move.happy_jump', $move->getConfigDependencyName());

    $moves = \Drupal::service('avatar.builder')->moves();
    $this->assertSame(['countfacts', 'eureka', 'glitch', 'happy_jump', 'welcome'], array_keys($moves));
    $this->assertSame(10.0, $moves['happy_jump']['duration']);
    $this->assertSame(['spine' => [-0.1, 0.0, 0.0]], $moves['happy_jump']['keyframes'][0]['bones']);

    $reply = new AvatarReply('Happy birthday!', 'happy_jump');
    $this->assertSame('', $reply->toArray()['gesture']);
    $this->assertSame('happy_jump', $reply->toArray(['happy_jump'])['gesture']);
    $this->assertSame('wave', (new AvatarReply('Hi', 'wave'))->toArray()['gesture']);
  }

}
