<?php

declare(strict_types=1);

namespace Drupal\avatar\Attribute;

use Drupal\Component\Plugin\Attribute\Plugin;
use Drupal\Core\StringTranslation\TranslatableMarkup;

/**
 * Defines an avatar mind: what decides how an avatar answers.
 */
#[\Attribute(\Attribute::TARGET_CLASS)]
final class AvatarMind extends Plugin {

  /**
   * Constructs an AvatarMind attribute.
   *
   * @param string $id
   *   The plugin ID.
   * @param \Drupal\Core\StringTranslation\TranslatableMarkup $label
   *   The name site builders see.
   * @param \Drupal\Core\StringTranslation\TranslatableMarkup|null $description
   *   What it does, in one sentence.
   * @param class-string|null $deriver
   *   The deriver class, if any.
   */
  public function __construct(
    public readonly string $id,
    public readonly TranslatableMarkup $label,
    public readonly ?TranslatableMarkup $description = NULL,
    public readonly ?string $deriver = NULL,
  ) {}

}
