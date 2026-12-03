<?php

declare(strict_types=1);

namespace Drupal\Tests\avatar\Kernel;

use Drupal\KernelTests\KernelTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * The avatar configuration says which values are valid.
 */
#[Group('avatar')]
#[RunTestsInSeparateProcesses]
final class AvatarConfigValidationTest extends KernelTestBase {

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
    $this->installConfig(['avatar']);
  }

  /**
   * Validates configuration data and returns the paths of the violations.
   */
  private function violations(string $name, array $data): array {
    $violations = $this->container->get('config.typed')->createFromNameAndData($name, $data)->validate();
    $paths = [];
    foreach ($violations as $violation) {
      $paths[] = $violation->getPropertyPath();
    }
    return $paths;
  }

  /**
   * What comes with the module is valid; values out of range are not.
   */
  public function testConstraints(): void {
    $config = $this->config('avatar.avatar.druplicon')->getRawData();
    $this->assertSame([], $this->violations('avatar.avatar.druplicon', $config));
    $this->assertSame([], $this->violations('avatar.settings', $this->config('avatar.settings')->getRawData()));

    $bad = $config;
    $bad['voice']['rate'] = 9;
    $bad['look']['size'] = 'giant';
    $bad['look']['colors'] = ['Hair' => 'red'];
    $bad['abilities']['cameras'] = 9;
    $bad['abilities']['camera_send'] = 'always';
    $bad['abilities']['pause_ms'] = 10;
    $bad['mind'] = 'no_such_mind';
    $paths = $this->violations('avatar.avatar.druplicon', $bad);
    $expected = [
      'voice.rate',
      'look.size',
      'look.colors.Hair',
      'abilities.cameras',
      'abilities.camera_send',
      'abilities.pause_ms',
      'mind',
    ];
    foreach ($expected as $path) {
      $this->assertContains($path, $paths);
    }

    $this->assertSame(['libraries'], $this->violations('avatar.settings', ['libraries' => 'somewhere']));
  }

}
