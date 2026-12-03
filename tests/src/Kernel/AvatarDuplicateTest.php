<?php

declare(strict_types=1);

namespace Drupal\Tests\avatar\Kernel;

use Drupal\avatar\Entity\Avatar;
use Drupal\avatar\Entity\AvatarMove;
use Drupal\KernelTests\KernelTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Avatars and moves can be duplicated, as core does for configuration.
 */
#[Group('avatar')]
#[RunTestsInSeparateProcesses]
final class AvatarDuplicateTest extends KernelTestBase {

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
   * A duplicate starts with no id, takes a new one and keeps the rest.
   */
  public function testDuplicate(): void {
    $this->installEntitySchema('user');
    $this->installConfig(['avatar']);

    $copy = Avatar::load('druplicon')->createDuplicate();
    $this->assertNull($copy->id());
    $this->assertNull(Avatar::create(['label' => 'New'])->id());
    $copy->set('id', 'druplicon_copy');
    $copy->set('label', 'Druplicon copy');
    $copy->save();
    $copy = Avatar::load('druplicon_copy');
    $this->assertSame(Avatar::load('druplicon')->getGreeting(), $copy->getGreeting());
    $this->assertNotSame(Avatar::load('druplicon')->uuid(), $copy->uuid());

    $move = AvatarMove::create(['id' => 'jump', 'label' => 'Jump']);
    $move->save();
    $twin = $move->createDuplicate();
    $this->assertNull($twin->id());
    $twin->set('id', 'jump_twice');
    $twin->save();
    $this->assertSame('Jump', AvatarMove::load('jump_twice')->label());
  }

}
