<?php

declare(strict_types=1);

namespace Drupal\Tests\avatar\Kernel;

use Drupal\avatar\Controller\AvatarOperationController;
use Drupal\avatar\Entity\Avatar;
use Drupal\KernelTests\KernelTestBase;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Avatars are enabled and disabled from the list of avatars.
 */
#[Group('avatar')]
#[RunTestsInSeparateProcesses]
final class AvatarStatusTest extends KernelTestBase {

  use UserCreationTrait;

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
    $this->installEntitySchema('node');
    $this->installEntitySchema('avatar_memory');
    $this->installConfig(['system', 'node', 'filter', 'avatar']);
    $this->setUpCurrentUser([], ['administer avatars', 'talk to avatars']);
  }

  /**
   * The list offers Disable, then Enable, and each one works.
   */
  public function testEnableDisable(): void {
    $list = $this->container->get('entity_type.manager')->getListBuilder('avatar');
    $operations = $list->getOperations(Avatar::load('druplicon'));
    $this->assertArrayHasKey('disable', $operations);
    $this->assertArrayNotHasKey('enable', $operations);
    $this->assertStringContainsString('/admin/structure/avatar/druplicon/disable', $operations['disable']['url']->toString());

    $routes = $this->container->get('router.route_provider');
    foreach (['enable', 'disable'] as $op) {
      $route = $routes->getRouteByName("entity.avatar.$op");
      $this->assertSame('TRUE', $route->getRequirement('_csrf_token'), "$op needs a token.");
      $this->assertSame('avatar.update', $route->getRequirement('_entity_access'));
    }

    $talker = $this->createUser(['talk to avatars']);
    $controller = AvatarOperationController::create($this->container);
    $response = $controller->performOperation(Avatar::load('druplicon'), 'disable');
    $this->assertStringEndsWith('/admin/structure/avatar', $response->getTargetUrl());
    $this->assertFalse(Avatar::load('druplicon')->status());
    $this->assertFalse(Avatar::load('druplicon')->access('view', $talker), 'Nobody talks to a disabled avatar.');

    $operations = $list->getOperations(Avatar::load('druplicon'));
    $this->assertArrayHasKey('enable', $operations);
    $this->assertArrayNotHasKey('disable', $operations);
    $controller->performOperation(Avatar::load('druplicon'), 'enable');
    $this->assertTrue(Avatar::load('druplicon')->status());
    $this->container->get('entity_type.manager')->getAccessControlHandler('avatar')->resetCache();
    $this->assertTrue(Avatar::load('druplicon')->access('view', $talker));
  }

}
