<?php

declare(strict_types=1);

namespace Drupal\avatar\Plugin\AvatarMind;

use Drupal\avatar\Attribute\AvatarMind;
use Drupal\avatar\AvatarMindBase;
use Drupal\avatar\AvatarReply;
use Drupal\avatar\AvatarTurn;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\StringTranslation\TranslatableMarkup;

/**
 * Answers from keywords and replies a site builder writes. Needs no AI.
 */
#[AvatarMind(
  id: 'scripted',
  label: new TranslatableMarkup('Scripted answers'),
  description: new TranslatableMarkup('Answers from keywords and replies you write. Needs no AI, and cannot see camera pictures.'),
)]
final class Scripted extends AvatarMindBase {

  /**
   * {@inheritdoc}
   */
  public function defaultConfiguration(): array {
    return [
      'answers' => [],
      'fallback' => '',
    ];
  }

  /**
   * {@inheritdoc}
   */
  public function buildConfigurationForm(array $form, FormStateInterface $form_state): array {
    $lines = [];
    foreach ($this->configuration['answers'] as $answer) {
      $lines[] = $answer['keywords'] . ' | ' . $answer['answer'];
    }
    $form['answers'] = [
      '#type' => 'textarea',
      '#title' => $this->t('Answers'),
      '#default_value' => implode("\n", $lines),
      '#rows' => 8,
      '#description' => $this->t('One answer per line: keywords separated by commas, a vertical bar, then the answer. The first line with a keyword that is in the message answers it. Example: <code>opening hours, open | We are open from nine to five.</code>'),
    ];
    $form['fallback'] = [
      '#type' => 'textarea',
      '#title' => $this->t('When nothing matches'),
      '#default_value' => $this->configuration['fallback'],
      '#rows' => 2,
    ];
    return $form;
  }

  /**
   * {@inheritdoc}
   */
  public function validateConfigurationForm(array &$form, FormStateInterface $form_state): void {
    foreach (preg_split('/\R/u', (string) $form_state->getValue('answers')) as $number => $line) {
      if (trim($line) === '') {
        continue;
      }
      [$keywords, $answer] = array_map('trim', explode('|', $line, 2)) + ['', ''];
      if ($keywords === '' || $answer === '') {
        $form_state->setError($form['answers'], $this->t('Line @number needs keywords, a vertical bar and an answer.', ['@number' => $number + 1]));
      }
    }
  }

  /**
   * {@inheritdoc}
   */
  public function submitConfigurationForm(array &$form, FormStateInterface $form_state): void {
    $answers = [];
    foreach (preg_split('/\R/u', (string) $form_state->getValue('answers')) as $line) {
      [$keywords, $answer] = array_map('trim', explode('|', $line, 2)) + ['', ''];
      if ($keywords !== '' && $answer !== '') {
        $answers[] = ['keywords' => $keywords, 'answer' => $answer];
      }
    }
    $this->configuration['answers'] = $answers;
    $this->configuration['fallback'] = trim((string) $form_state->getValue('fallback'));
  }

  /**
   * {@inheritdoc}
   */
  public function respond(AvatarTurn $turn): AvatarReply {
    $greeting = $turn->avatar->getGreeting() ?: (string) $this->t('Hello!');
    $message = mb_strtolower(trim($turn->message));
    if ($message === '') {
      return new AvatarReply($greeting, 'wave');
    }
    foreach ($this->configuration['answers'] as $answer) {
      foreach (array_filter(array_map('trim', explode(',', mb_strtolower($answer['keywords'])))) as $keyword) {
        if (preg_match('/(^|\W)' . preg_quote($keyword, '/') . '($|\W)/u', $message)) {
          return new AvatarReply($answer['answer'], 'nod');
        }
      }
    }
    if (preg_match('/^(hi|hello|hey|good (morning|afternoon|evening))\b/u', $message)) {
      return new AvatarReply($greeting, 'wave');
    }
    if (preg_match('/^(bye|goodbye|see you)\b/u', $message)) {
      return new AvatarReply((string) $this->t('Goodbye! Come back soon.'), 'bye');
    }
    if ($turn->images) {
      return new AvatarReply((string) $this->t('I cannot see pictures yet. Give me a mind that can, with AI Avatar.'), 'shrug');
    }
    return new AvatarReply($this->configuration['fallback'] ?: (string) $this->t('I do not know that yet.'), 'shrug');
  }

}
