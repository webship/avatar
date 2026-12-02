<?php

declare(strict_types=1);

namespace Drupal\Tests\avatar\Kernel;

use Drupal\Core\Extension\Requirement\RequirementSeverity;
use Drupal\KernelTests\KernelTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * The status report says where the 3D libraries load from.
 */
#[Group('avatar')]
#[RunTestsInSeparateProcesses]
final class AvatarRequirementsTest extends KernelTestBase {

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
   * CDN, local copies, or an error when local copies are asked for but missing.
   */
  public function testLibraries(): void {
    $this->installConfig(['avatar']);
    $requirement = fn () => $this->container->get('module_handler')->invoke('avatar', 'runtime_requirements')['avatar_libraries'];

    $this->config('avatar.settings')->set('libraries', 'cdn')->save();
    $this->assertSame(RequirementSeverity::Info, $requirement()['severity']);
    $this->assertSame('CDN', (string) $requirement()['value']);

    // The copies this site has, or not, decide the rest.
    $local = is_file($this->root . '/libraries/three/build/three.module.min.js')
      && is_file($this->root . '/libraries/three-vrm/lib/three-vrm.module.min.js');
    $this->config('avatar.settings')->set('libraries', 'local')->save();
    $this->assertSame($local ? RequirementSeverity::OK : RequirementSeverity::Error, $requirement()['severity']);
    $this->assertSame($local ? 'Local copies' : 'Missing', (string) $requirement()['value']);

    $this->config('avatar.settings')->set('libraries', 'auto')->save();
    $this->assertSame($local ? RequirementSeverity::OK : RequirementSeverity::Info, $requirement()['severity']);
  }

}
