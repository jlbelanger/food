import { mockServerError } from '../../support/commands.js';

describe('register', () => {
	describe('with username that is taken', () => {
		it('shows an error', () => {
			cy.intercept('POST', '**/api/auth/register').as('register');

			cy.clearCookies();
			cy.visit('/register');
			cy.get('[name="username"]').type(Cypress.expose('taken_username'));
			cy.get('[name="email"]').type(`foo+${Date.now()}@example.com`);
			cy.get('[name="password"]').type(Cypress.expose('default_password'));
			cy.get('[name="password_confirmation"]').type(Cypress.expose('default_password'));
			cy.get('[type="submit"]').click();
			cy.wait('@register').its('response.statusCode').should('equal', 422);
			cy.get('#username-error').invoke('text').should('equal', 'The username has already been taken.');
		});
	});

	describe('with email that is taken', () => {
		it('shows an error', () => {
			cy.intercept('POST', '**/api/auth/register').as('register');

			cy.clearCookies();
			cy.visit('/register');
			cy.get('[name="username"]').type(`foo${Date.now()}`);
			cy.get('[name="email"]').type(Cypress.expose('taken_email'));
			cy.get('[name="password"]').type(Cypress.expose('default_password'));
			cy.get('[name="password_confirmation"]').type(Cypress.expose('default_password'));
			cy.get('[type="submit"]').click();
			cy.wait('@register').its('response.statusCode').should('equal', 422);
			cy.get('#email-error').invoke('text').should('equal', 'The email has already been taken.');
		});
	});

	describe('with mismatched passwords', () => {
		it('shows an error', () => {
			cy.intercept('POST', '**/api/auth/register').as('register');

			const username = `foo${Date.now()}`;
			cy.clearCookies();
			cy.visit('/register');
			cy.get('[name="username"]').type(username);
			cy.get('[name="email"]').type(`${username}@example.com`);
			cy.get('[name="password"]').type(`${Cypress.expose('default_password')}1`);
			cy.get('[name="password_confirmation"]').type(`${Cypress.expose('default_password')}2`);
			cy.get('[type="submit"]').click();
			cy.wait('@register').its('response.statusCode').should('equal', 422);
			cy.get('#password-error').invoke('text').should('equal', 'The password confirmation does not match.');
		});
	});

	describe('with valid input', () => {
		it('works', () => {
			cy.intercept('GET', '**/api/calendar/*').as('getCalendar');
			cy.intercept('POST', '**/api/auth/register').as('register');
			cy.intercept('POST', '**/api/auth/login').as('login');
			cy.intercept('GET', '**/api/users/*').as('getUser');
			cy.intercept('DELETE', '**/api/users/*').as('deleteUser');

			// Register.
			const username = `foo${Date.now()}`;
			const email = `${username}@example.com`;
			cy.clearCookies();
			cy.visit('/register');
			cy.get('[name="username"]').type(username);
			cy.get('[name="email"]').type(email);
			cy.get('[name="password"]').type(Cypress.expose('default_password'));
			cy.get('[name="password_confirmation"]').type(Cypress.expose('default_password'));
			cy.get('[type="submit"]').click();
			cy.wait('@register').its('response.statusCode').should('equal', 204);
			cy.location('pathname').should('eq', Cypress.expose('public_path'));
			cy.get('.formosa-alert--success').first().invoke('text')
				.should('equal', `Check your email (${email}) to continue the registration process.`);

			// Verify email.
			// TODO: With expired token on page load.
			// TODO: With expired token on submit.
			cy.origin(Cypress.expose('mail_url'), () => {
				cy.visit(Cypress.expose('mail_url'));
				cy.contains(`[${Cypress.expose('site_name')}] Verify Email Address`).click();
				cy.get('#nav-plain-text-tab').click();
				cy.get('[href*="/verify-email"]').invoke('attr', 'href');
			}).then((verifyEmailUrl) => {
				// TODO: With invalid token.
				// TODO: With invalid signature.
				cy.visit(verifyEmailUrl);
				cy.get('[data-cy="verify"]').click();
				cy.closeToast('Email verified successfully.');

				// Login.
				cy.get('[name="username"]').type(username);
				cy.get('[name="password"]').type(Cypress.expose('default_password'));
				cy.get('[type="submit"]').click();
				cy.wait('@login').its('response.statusCode').should('equal', 200);
				cy.location('pathname').should('eq', Cypress.expose('public_path'));

				// Set measurement units.
				cy.get('[data-cy="profile"]').click();
				cy.get('#height + .formosa-suffix').should('contain', 'centimetres');
				cy.get('[id="weight.weight"] + .formosa-suffix').should('contain', 'kgs');
				cy.get('#measurement_units').select('imperial (weight in pounds, height in inches)');
				cy.get('#height + .formosa-suffix').should('contain', 'inches');
				cy.get('[id="weight.weight"] + .formosa-suffix').should('contain', 'lbs');
				cy.get('#save-bmi').click();
				cy.get('#measurement_units').should('be.disabled');

				// Shows correct weight units on diary.
				cy.get('.nav__link').contains('Diary').click();
				cy.get('#weight + .formosa-suffix').should('contain', 'lbs');

				// Shows correct weight units on calendar.
				cy.setWeight('130.5');
				cy.get('.nav__link').contains('Calendar').click();
				cy.wait('@getCalendar').its('response.statusCode').should('equal', 200);
				cy.get('.calendar__item').contains('130.5 lbs').should('be.visible');

				// Delete.
				cy.get('[data-cy="profile"]').click();
				cy.wait('@getUser').its('response.statusCode').should('equal', 200);
				cy.get('.formosa-button--danger').contains('Delete account').click();
				cy.get('dialog .formosa-button--danger').contains('Delete').click();
				cy.wait('@deleteUser').its('response.statusCode').should('equal', 204);
				cy.location('pathname').should('eq', Cypress.expose('public_path'));
			});
		});
	});

	describe('with server error', () => {
		it('shows an error', () => {
			mockServerError('POST', '**/api/auth/register').as('register');

			const username = `foo${Date.now()}`;
			cy.clearCookies();
			cy.visit('/register');
			cy.get('[name="username"]').type(username);
			cy.get('[name="email"]').type(`${username}@example.com`);
			cy.get('[name="password"]').type(Cypress.expose('default_password'));
			cy.get('[name="password_confirmation"]').type(Cypress.expose('default_password'));
			cy.get('[type="submit"]').click();
			cy.wait('@register').its('response.statusCode').should('equal', 500);
			cy.get('.formosa-alert--error').invoke('text').should('equal', 'Error: Unable to connect to the server. Please try again later.');
		});
	});
});
