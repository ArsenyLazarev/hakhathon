document.getElementById('authForm').addEventListener('submit', async function (e) {
    e.preventDefault();

    const formData = new FormData(this);
    const data = {
        firstName: formData.get('firstName'),
        lastName: formData.get('lastName'),
        password: formData.get('password')
    };

    try {
        const response = await fetch('/auth', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(data)
        });

        const result = await response.json();
        const message = document.getElementById('message');

        if (result.success) {
            message.textContent = result.message;
            message.className = 'success';

            // Сохраняем данные пользователя с ролью
            localStorage.setItem('user', JSON.stringify(result.user));

            setTimeout(() => {
                // Редирект в зависимости от роли
                if (result.user.role === 'admin') {
                    window.location.href = '/admin';
                } else {
                    window.location.href = '/schedule';
                }
            }, 1000);
        } else {
            message.textContent = result.message;
            message.className = 'error';
        }
    } catch (error) {
        console.error('Ошибка:', error);
        document.getElementById('message').textContent = 'Ошибка соединения';
        document.getElementById('message').className = 'error';
    }
});